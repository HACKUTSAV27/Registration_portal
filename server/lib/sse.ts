import type { Request, Response } from 'express';
import { env } from '../config/env.js';

interface SseClient {
  res: Response;
  ip: string;
}

/**
 * Scalable SSE hub with global & per-IP connection limits, keepalive heartbeats,
 * debounced global broadcasts (avoiding thundering-herd storms), and clean shutdown draining.
 */
class SseHub {
  private readonly clients = new Set<SseClient>();
  private readonly perIpCount = new Map<string, number>();
  private readonly pendingScopes = new Set<string>();
  private flushTimer: NodeJS.Timeout | null = null;
  private keepaliveTimer: NodeJS.Timeout | null = null;

  constructor() {
    this.keepaliveTimer = setInterval(() => {
      for (const client of this.clients) {
        if (client.res.writableEnded || client.res.destroyed) {
          this.removeClient(client);
          continue;
        }
        try {
          client.res.write(': keepalive\n\n');
        } catch {
          this.removeClient(client);
        }
      }
    }, 25_000);
    this.keepaliveTimer.unref();
  }

  get clientCount(): number {
    return this.clients.size;
  }

  connect(req: Request, res: Response): boolean {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const currentIpCount = this.perIpCount.get(ip) ?? 0;
    if (this.clients.size >= env.maxSseClients || currentIpCount >= env.maxSsePerIp) {
      return false;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    req.socket?.setTimeout(0);
    req.socket?.setNoDelay(true);
    req.socket?.setKeepAlive(true);
    res.socket?.setTimeout(0);
    res.flushHeaders?.();
    res.write(`event: connected\ndata: ${JSON.stringify({ serverTimeMs: Date.now() })}\n\n`);

    const client: SseClient = { res, ip };
    this.clients.add(client);
    this.perIpCount.set(ip, currentIpCount + 1);

    const cleanup = () => this.removeClient(client);
    req.on('close', cleanup);
    req.on('aborted', cleanup);
    res.on('close', cleanup);
    res.on('error', cleanup);
    return true;
  }

  private removeClient(client: SseClient): void {
    if (!this.clients.delete(client)) return;
    const prev = this.perIpCount.get(client.ip) ?? 1;
    if (prev <= 1) this.perIpCount.delete(client.ip);
    else this.perIpCount.set(client.ip, prev - 1);
  }

  broadcastTimer(snapshot: unknown): void {
    if (this.clients.size === 0) return;
    const payload = `event: timer\ndata: ${JSON.stringify(snapshot)}\n\n`;
    for (const client of this.clients) {
      try {
        client.res.write(payload);
      } catch {
        this.removeClient(client);
      }
    }
  }

  /**
   * Debounces global roleSync broadcasts by 120ms so rapid sequential admin edits
   * coalesce into a single event rather than triggering simultaneous client reloads.
   */
  broadcastGlobalSync(scope: string): void {
    if (this.clients.size === 0) return;
    this.pendingScopes.add(scope);
    if (this.flushTimer) return;

    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      const scopes = Array.from(this.pendingScopes);
      this.pendingScopes.clear();
      if (scopes.length === 0 || this.clients.size === 0) return;

      const msg = `event: roleSync\ndata: ${JSON.stringify({
        scope: scopes.length === 1 ? scopes[0] : 'multi',
        scopes,
        ts: Date.now(),
      })}\n\n`;

      for (const client of this.clients) {
        try {
          client.res.write(msg);
        } catch {
          this.removeClient(client);
        }
      }
    }, 120);
    this.flushTimer.unref();
  }

  shutdown(): void {
    if (this.keepaliveTimer) clearInterval(this.keepaliveTimer);
    if (this.flushTimer) clearTimeout(this.flushTimer);
    for (const client of this.clients) {
      try {
        client.res.end();
      } catch {
        // ignore
      }
    }
    this.clients.clear();
    this.perIpCount.clear();
  }
}

export const sseHub = new SseHub();
