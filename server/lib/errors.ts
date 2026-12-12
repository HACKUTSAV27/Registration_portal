import type { NextFunction, Request, Response } from 'express';
import { SupabaseError } from '../data/supabaseClient.js';

export class HttpError extends Error {
  status: number;
  code?: string;
  extra?: Record<string, unknown>;

  constructor(status: number, message: string, code?: string, extra?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

export const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };

export function errorMiddleware(
  err: Error & { type?: string; status?: number; code?: string },
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof HttpError) {
    res.status(err.status).json({
      error: err.message,
      ...(err.code ? { code: err.code } : {}),
      ...(err.extra ?? {}),
    });
    return;
  }
  if (err?.type === 'entity.too.large' || err?.status === 413) {
    res.status(413).json({ error: 'Payload exceeds maximum allowed size.' });
    return;
  }
  if (err instanceof SupabaseError) {
    const status =
      err.code === '23505'
        ? 409
        : err.status >= 400 && err.status < 500
        ? err.status
        : 500;
    const message =
      err.code === '23505'
        ? 'A duplicate record already exists with this unique identifier.'
        : status === 500
        ? 'Upstream database request failed.'
        : err.message;
    res.status(status).json({ error: message });
    return;
  }
  console.error('[API ERROR]', err);
  res.status(500).json({ error: 'Internal server error.' });
}
