import { Router } from 'express';
import { sbHealthCheck } from '../data/supabaseClient.js';
import {
  bootstrapSupabaseStore,
  getCachedMealSlotRows,
  getCachedScheduleRows,
  getEventConfig,
  getLiveEventTimer,
} from '../data/supabaseStore.js';
import { asyncHandler } from '../lib/errors.js';
import { sseHub } from '../lib/sse.js';

export const publicRouter = Router();

publicRouter.get(
  '/health',
  asyncHandler(async (_req, res) => {
    const db = await sbHealthCheck();
    res.status(db.ok ? 200 : 503).json({
      ok: db.ok,
      database: 'supabase',
      dbLatencyMs: db.latencyMs,
      sseClients: sseHub.clientCount,
      uptimeSec: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  })
);

publicRouter.get(
  '/ready',
  asyncHandler(async (_req, res) => {
    await bootstrapSupabaseStore();
    const db = await sbHealthCheck();
    res.status(db.ok ? 200 : 503).json({ ready: db.ok });
  })
);

publicRouter.get('/events', (req, res) => {
  const accepted = sseHub.connect(req, res);
  if (!accepted) {
    res.status(503).json({ error: 'Too many active real-time event connections.' });
  }
});

publicRouter.get(
  '/timer',
  asyncHandler(async (_req, res) => {
    await bootstrapSupabaseStore();
    res.json(await getLiveEventTimer());
  })
);

/**
 * Public cached event landing metadata for unauthenticated Landing & About views.
 */
publicRouter.get(
  '/event/home',
  asyncHandler(async (_req, res) => {
    await bootstrapSupabaseStore();
    const [cfg, timer, scheduleRows] = await Promise.all([
      getEventConfig(),
      getLiveEventTimer(),
      getCachedScheduleRows(),
    ]);
    res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=30');
    res.json({
      eventConfig: cfg.config,
      eventTimer: timer,
      feePerTeam: cfg.feePerTeam,
      organizers: cfg.organizers,
      schedule: scheduleRows.map((s) => ({
        id: s.schedule_code,
        day: s.day_label,
        dateLabel: s.date_label,
        time: s.time_label,
        endTime: s.end_time ?? undefined,
        title: s.title,
        description: s.description,
        venue: s.venue,
        category: s.category,
        progress: s.progress,
        bookmarked: false,
      })),
    });
  })
);

publicRouter.get(
  '/event/about',
  asyncHandler(async (_req, res) => {
    await bootstrapSupabaseStore();
    const [cfg, schedule, meals] = await Promise.all([
      getEventConfig(),
      getCachedScheduleRows(),
      getCachedMealSlotRows(),
    ]);
    res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=120');
    res.json({
      eventConfig: cfg.config,
      organizers: cfg.organizers,
      scheduleCount: schedule.length,
      mealSlotCount: meals.length,
    });
  })
);
