import fs from 'node:fs';
import path from 'node:path';
import express, { Router } from 'express';
import { env } from './config/env.js';
import { assertSupabaseConfig } from './data/supabaseClient.js';
import { bootstrapSupabaseStore } from './data/supabaseStore.js';
import { errorMiddleware } from './lib/errors.js';
import { sseHub } from './lib/sse.js';
import {
  corsMiddleware,
  globalApiLimiter,
  responseCompressionMiddleware,
  securityHeadersAndCsrfMiddleware,
} from './middleware/security.js';
import { adminRouter } from './routes/admin.js';
import { gatewayRouter } from './routes/gateway.js';
import { participantRouter } from './routes/participant.js';
import { publicRouter } from './routes/public.js';
import { volunteerRouter } from './routes/volunteer.js';

assertSupabaseConfig();

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  if (env.trustProxy) {
    app.set('trust proxy', 1);
  }

  app.use(corsMiddleware);
  app.use(securityHeadersAndCsrfMiddleware);
  app.use(responseCompressionMiddleware);
  app.use(
    express.json({
      limit: '128kb',
      verify: (req, _res, buf) => {
        if ((req.url || '').includes('/payment/razorpay/webhook')) {
          (req as express.Request & { rawBody?: Buffer }).rawBody = Buffer.from(buf);
        }
      },
    })
  );

  // Mount unified domain routers under both /api (existing SPA) and /api/v1 (future clients)
  const apiRouter = Router();
  apiRouter.use(globalApiLimiter.middleware('Global API rate limit exceeded.'));
  apiRouter.use(publicRouter);
  apiRouter.use(gatewayRouter);
  apiRouter.use(participantRouter);
  apiRouter.use(volunteerRouter);
  apiRouter.use(adminRouter);
  apiRouter.use((_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use('/api/v1', apiRouter);
  app.use('/api', apiRouter);

  // Centralized error serialization
  app.use(errorMiddleware);

  // Serve production SPA assets with immutable hashed caching and no-cache HTML fallback
  const distDir = path.resolve(process.cwd(), 'dist');
  if (fs.existsSync(distDir)) {
    app.use(
      express.static(distDir, {
        maxAge: '1y',
        immutable: true,
        index: false,
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}

const app = createApp();

bootstrapSupabaseStore()
  .then(() => {
    const server = app.listen(env.port, () => {
      console.log(
        `[HACKUTSAV'27 API] Listening on http://localhost:${env.port} (Modular Supabase backend ready)`
      );
    });

    server.keepAliveTimeout = 65_000;
    server.headersTimeout = 66_000;

    const gracefulShutdown = (signal: string) => {
      console.log(`[HACKUTSAV'27 API] ${signal} received, draining connections...`);
      sseHub.shutdown();
      server.close(() => {
        process.exit(0);
      });
      setTimeout(() => process.exit(0), 5000).unref();
    };

    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));
  })
  .catch((err) => {
    console.error("[HACKUTSAV'27 API] Failed to initialize Supabase connection:", err);
    process.exit(1);
  });
