import fs from 'node:fs';
import path from 'node:path';

// Load local .env into process.env if present (Node 24 native loader)
const envPath = path.resolve(process.cwd(), '.env');
if (fs.existsSync(envPath) && typeof process.loadEnvFile === 'function') {
  try {
    process.loadEnvFile(envPath);
  } catch {
    // Ignore if already loaded or malformed
  }
}

const SUPABASE_URL = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY || '';
export const AVATARS_BUCKET = process.env.SUPABASE_AVATARS_BUCKET || 'avatars';

export function assertSupabaseConfig(): void {
  if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) {
    throw new Error(
      'Missing SUPABASE_URL or SUPABASE_SECRET_KEY in environment (.env). Cannot connect to Supabase.'
    );
  }
}

function authHeaders(extra?: Record<string, string>): Record<string, string> {
  assertSupabaseConfig();
  return {
    apikey: SUPABASE_SECRET_KEY,
    Authorization: `Bearer ${SUPABASE_SECRET_KEY}`,
    ...(extra ?? {}),
  };
}

export class SupabaseError extends Error {
  status: number;
  code?: string;
  details?: string;

  constructor(message: string, status: number, code?: string, details?: string) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const text = await res.text();
  if (!res.ok) {
    let msg = `Supabase request failed (${res.status})`;
    let code: string | undefined;
    let details: string | undefined;
    try {
      const parsed = JSON.parse(text) as { message?: string; error?: string; code?: string; details?: string };
      msg = parsed.message || parsed.error || msg;
      code = parsed.code;
      details = parsed.details;
    } catch {
      if (text) msg = text;
    }
    throw new SupabaseError(msg, res.status, code, details);
  }
  if (!text) return [] as unknown as T;
  return JSON.parse(text) as T;
}

export async function sbSelect<T>(
  table: string,
  query = 'select=*'
): Promise<T[]> {
  const url = `${SUPABASE_URL}/rest/v1/${table}${query ? `?${query}` : ''}`;
  const res = await fetch(url, {
    method: 'GET',
    headers: authHeaders({ Accept: 'application/json' }),
  });
  return parseJsonOrThrow<T[]>(res);
}

export async function sbSelectSingle<T>(
  table: string,
  query = 'select=*'
): Promise<T | null> {
  const rows = await sbSelect<T>(table, query);
  return rows[0] ?? null;
}

export async function sbInsert<T>(
  table: string,
  payload: Record<string, unknown> | Array<Record<string, unknown>>,
  options?: { upsert?: boolean; onConflict?: string }
): Promise<T[]> {
  const preferParts = ['return=representation'];
  if (options?.upsert) {
    preferParts.push('resolution=merge-duplicates');
  }
  const conflictQuery = options?.onConflict ? `?on_conflict=${encodeURIComponent(options.onConflict)}` : '';
  const url = `${SUPABASE_URL}/rest/v1/${table}${conflictQuery}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: authHeaders({
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Prefer: preferParts.join(','),
    }),
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<T[]>(res);
}

export async function sbUpdate<T>(
  table: string,
  filterQuery: string,
  patch: Record<string, unknown>
): Promise<T[]> {
  const url = `${SUPABASE_URL}/rest/v1/${table}?${filterQuery}`;
  const res = await fetch(url, {
    method: 'PATCH',
    headers: authHeaders({
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Prefer: 'return=representation',
    }),
    body: JSON.stringify(patch),
  });
  return parseJsonOrThrow<T[]>(res);
}

export async function sbDelete<T = Record<string, unknown>>(
  table: string,
  filterQuery: string
): Promise<T[]> {
  const url = `${SUPABASE_URL}/rest/v1/${table}?${filterQuery}`;
  const res = await fetch(url, {
    method: 'DELETE',
    headers: authHeaders({
      Accept: 'application/json',
      Prefer: 'return=representation',
    }),
  });
  return parseJsonOrThrow<T[]>(res);
}

export async function sbHealthCheck(): Promise<boolean> {
  assertSupabaseConfig();
  const res = await fetch(`${SUPABASE_URL}/rest/v1/event_config?select=id&limit=1`, {
    method: 'GET',
    headers: authHeaders({ Accept: 'application/json' }),
  });
  return res.ok;
}

// ============================================================================
// SUPABASE STORAGE (AVATARS BUCKET)
// ============================================================================

let bucketEnsured = false;

export async function ensureAvatarsBucket(): Promise<void> {
  if (bucketEnsured) return;
  assertSupabaseConfig();
  const listRes = await fetch(`${SUPABASE_URL}/storage/v1/bucket/${encodeURIComponent(AVATARS_BUCKET)}`, {
    method: 'GET',
    headers: authHeaders(),
  });
  if (listRes.ok) {
    bucketEnsured = true;
    return;
  }
  const createRes = await fetch(`${SUPABASE_URL}/storage/v1/bucket`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      id: AVATARS_BUCKET,
      name: AVATARS_BUCKET,
      public: false,
      file_size_limit: 5 * 1024 * 1024,
      allowed_mime_types: ['image/jpeg', 'image/png', 'image/webp'],
    }),
  });
  if (!createRes.ok && createRes.status !== 409) {
    const txt = await createRes.text();
    throw new Error(`Failed to ensure Supabase avatars bucket (${createRes.status}): ${txt}`);
  }
  bucketEnsured = true;
}

export async function uploadAvatarObject(
  objectPath: string,
  body: Buffer,
  mimeType: string
): Promise<void> {
  await ensureAvatarsBucket();
  const encodedPath = objectPath.split('/').map(encodeURIComponent).join('/');
  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${encodeURIComponent(AVATARS_BUCKET)}/${encodedPath}`, {
    method: 'POST',
    headers: authHeaders({
      'Content-Type': mimeType,
      'x-upsert': 'true',
    }),
    body: new Uint8Array(body),
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Supabase avatar upload failed (${res.status}): ${txt}`);
  }
}

export async function downloadAvatarObject(
  objectPath: string
): Promise<{ buffer: Buffer; contentType: string } | null> {
  await ensureAvatarsBucket();
  const encodedPath = objectPath.split('/').map(encodeURIComponent).join('/');
  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${encodeURIComponent(AVATARS_BUCKET)}/${encodedPath}`, {
    method: 'GET',
    headers: authHeaders(),
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    return null;
  }
  const arr = await res.arrayBuffer();
  return {
    buffer: Buffer.from(arr),
    contentType: res.headers.get('content-type') || 'application/octet-stream',
  };
}

export async function deleteAvatarObject(objectPath: string): Promise<void> {
  if (!objectPath) return;
  await ensureAvatarsBucket();
  const encodedPath = objectPath.split('/').map(encodeURIComponent).join('/');
  await fetch(`${SUPABASE_URL}/storage/v1/object/${encodeURIComponent(AVATARS_BUCKET)}/${encodedPath}`, {
    method: 'DELETE',
    headers: authHeaders(),
  });
}
