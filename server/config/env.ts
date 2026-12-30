import fs from 'node:fs';
import path from 'node:path';

// Load local .env once at startup before reading configuration
const envPath = path.resolve(process.cwd(), '.env');
if (fs.existsSync(envPath) && typeof process.loadEnvFile === 'function') {
  try {
    process.loadEnvFile(envPath);
  } catch {
    // Ignore if already loaded or malformed
  }
}

function parseIntEnv(key: string, fallback: number, min = 1): number {
  const raw = process.env[key];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed >= min ? parsed : fallback;
}

export const env = {
  port: parseIntEnv('PORT', 3001),
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction: process.env.NODE_ENV === 'production',
  trustProxy: process.env.TRUST_PROXY === 'true' || process.env.TRUST_PROXY === '1',

  supabaseUrl: (process.env.SUPABASE_URL || '').replace(/\/+$/, ''),
  supabaseSecretKey: process.env.SUPABASE_SECRET_KEY || '',
  avatarsBucket: process.env.SUPABASE_AVATARS_BUCKET || 'avatars',

  corsOrigins: (process.env.CORS_ORIGIN || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),

  adminKey: process.env.ADMIN_KEY || '',
  qrSigningSecret: process.env.QR_SIGNING_SECRET || '',
  razorpayKeyId: (process.env.RAZORPAY_KEY_ID || '').trim(),
  razorpayKeySecret: (process.env.RAZORPAY_KEY_SECRET || '').trim(),
  razorpayWebhookSecret: (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim(),
  googleClientId: (process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID || '').trim(),
  googleJwksUri: 'https://www.googleapis.com/oauth2/v3/certs',

  sessionTtlMs: parseIntEnv('SESSION_TTL_MS', 12 * 60 * 60 * 1000, 60_000),
  sessionCacheTtlMs: parseIntEnv('SESSION_CACHE_TTL_MS', 10_000, 1_000),
  sharedCacheTtlMs: parseIntEnv('SHARED_CACHE_TTL_MS', 60_000, 1_000),
  timerCacheTtlMs: parseIntEnv('TIMER_CACHE_TTL_MS', 10_000, 1_000),

  maxSseClients: parseIntEnv('MAX_SSE_CLIENTS', 1000, 10),
  maxSsePerIp: parseIntEnv('MAX_SSE_PER_IP', 6, 1),
  maxConcurrentArgon2: parseIntEnv('MAX_CONCURRENT_ARGON2', 4, 1),
  supabaseTimeoutMs: parseIntEnv('SUPABASE_TIMEOUT_MS', 10_000, 1_000),
} as const;
