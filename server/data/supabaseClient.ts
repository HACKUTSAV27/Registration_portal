import { env } from '../config/env.js';

export const AVATARS_BUCKET = env.avatarsBucket;

export function assertSupabaseConfig(): void {
  if (!env.supabaseUrl || !env.supabaseSecretKey) {
    throw new Error(
      'Missing SUPABASE_URL or SUPABASE_SECRET_KEY in environment (.env). Cannot connect to Supabase.'
    );
  }
}

function authHeaders(extra?: Record<string, string>): Record<string, string> {
  assertSupabaseConfig();
  return {
    apikey: env.supabaseSecretKey,
    Authorization: `Bearer ${env.supabaseSecretKey}`,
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

const RETRYABLE_STATUSES = new Set([429, 502, 503, 504]);

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  retries = 0
): Promise<Response> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const res = await fetch(url, {
        ...init,
        signal: AbortSignal.timeout(env.supabaseTimeoutMs),
      });
      if (retries > 0 && attempt < retries && RETRYABLE_STATUSES.has(res.status)) {
        await new Promise((r) => setTimeout(r, 120 * (attempt + 1)));
        continue;
      }
      return res;
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 120 * (attempt + 1)));
        continue;
      }
    }
  }
  throw lastErr;
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const text = await res.text();
  if (!res.ok) {
    let msg = `Supabase request failed (${res.status})`;
    let code: string | undefined;
    let details: string | undefined;
    try {
      const parsed = JSON.parse(text) as {
        message?: string;
        error?: string;
        code?: string;
        details?: string;
      };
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

export async function sbSelect<T>(table: string, query = 'select=*'): Promise<T[]> {
  const url = `${env.supabaseUrl}/rest/v1/${table}${query ? `?${query}` : ''}`;
  const res = await fetchWithTimeout(
    url,
    {
      method: 'GET',
      headers: authHeaders({ Accept: 'application/json' }),
    },
    2
  );
  return parseJsonOrThrow<T[]>(res);
}

export async function sbSelectPaged<T>(
  table: string,
  query = 'select=*',
  limit = 50,
  offset = 0
): Promise<{ rows: T[]; total: number }> {
  const sep = query ? '&' : '';
  const url = `${env.supabaseUrl}/rest/v1/${table}?${query}${sep}limit=${limit}&offset=${offset}`;
  const res = await fetchWithTimeout(
    url,
    {
      method: 'GET',
      headers: authHeaders({
        Accept: 'application/json',
        Prefer: 'count=exact',
      }),
    },
    2
  );
  const contentRange = res.headers.get('content-range') || '';
  const rows = await parseJsonOrThrow<T[]>(res);
  const slashIdx = contentRange.lastIndexOf('/');
  const parsedTotal = slashIdx !== -1 ? Number(contentRange.slice(slashIdx + 1)) : rows.length;
  return {
    rows,
    total: Number.isFinite(parsedTotal) ? parsedTotal : rows.length,
  };
}

export async function sbSelectSingle<T>(table: string, query = 'select=*'): Promise<T | null> {
  const sep = query ? '&' : '';
  const finalQuery = /limit=\d+/i.test(query) ? query : `${query}${sep}limit=1`;
  const rows = await sbSelect<T>(table, finalQuery);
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
  const conflictQuery = options?.onConflict
    ? `?on_conflict=${encodeURIComponent(options.onConflict)}`
    : '';
  const url = `${env.supabaseUrl}/rest/v1/${table}${conflictQuery}`;
  const res = await fetchWithTimeout(url, {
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
  const url = `${env.supabaseUrl}/rest/v1/${table}?${filterQuery}`;
  const res = await fetchWithTimeout(url, {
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
  const url = `${env.supabaseUrl}/rest/v1/${table}?${filterQuery}`;
  const res = await fetchWithTimeout(url, {
    method: 'DELETE',
    headers: authHeaders({
      Accept: 'application/json',
      Prefer: 'return=representation',
    }),
  });
  return parseJsonOrThrow<T[]>(res);
}

export async function sbHealthCheck(): Promise<{ ok: boolean; latencyMs: number }> {
  assertSupabaseConfig();
  const start = Date.now();
  try {
    const res = await fetchWithTimeout(
      `${env.supabaseUrl}/rest/v1/event_config?select=id&limit=1`,
      {
        method: 'GET',
        headers: authHeaders({ Accept: 'application/json' }),
      },
      1
    );
    return { ok: res.ok, latencyMs: Date.now() - start };
  } catch {
    return { ok: false, latencyMs: Date.now() - start };
  }
}

// ============================================================================
// SUPABASE STORAGE (AVATARS BUCKET)
// ============================================================================

let bucketFlight: Promise<void> | null = null;
let bucketEnsured = false;

export async function ensureAvatarsBucket(): Promise<void> {
  if (bucketEnsured) return;
  if (bucketFlight) return bucketFlight;

  bucketFlight = (async () => {
    assertSupabaseConfig();
    const listRes = await fetchWithTimeout(
      `${env.supabaseUrl}/storage/v1/bucket/${encodeURIComponent(AVATARS_BUCKET)}`,
      {
        method: 'GET',
        headers: authHeaders(),
      },
      1
    );
    if (listRes.ok) {
      bucketEnsured = true;
      return;
    }
    const createRes = await fetchWithTimeout(
      `${env.supabaseUrl}/storage/v1/bucket`,
      {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          id: AVATARS_BUCKET,
          name: AVATARS_BUCKET,
          public: false,
          file_size_limit: 5 * 1024 * 1024,
          allowed_mime_types: ['image/jpeg', 'image/png', 'image/webp'],
        }),
      }
    );
    if (!createRes.ok && createRes.status !== 409) {
      const txt = await createRes.text();
      throw new Error(`Failed to ensure Supabase avatars bucket (${createRes.status}): ${txt}`);
    }
    bucketEnsured = true;
  })().finally(() => {
    bucketFlight = null;
  });

  return bucketFlight;
}

export async function uploadAvatarObject(
  objectPath: string,
  body: Buffer,
  mimeType: string
): Promise<void> {
  await ensureAvatarsBucket();
  const encodedPath = objectPath.split('/').map(encodeURIComponent).join('/');
  const res = await fetchWithTimeout(
    `${env.supabaseUrl}/storage/v1/object/${encodeURIComponent(AVATARS_BUCKET)}/${encodedPath}`,
    {
      method: 'POST',
      headers: authHeaders({
        'Content-Type': mimeType,
        'x-upsert': 'true',
      }),
      body: new Uint8Array(body),
    }
  );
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
  const res = await fetchWithTimeout(
    `${env.supabaseUrl}/storage/v1/object/${encodeURIComponent(AVATARS_BUCKET)}/${encodedPath}`,
    {
      method: 'GET',
      headers: authHeaders(),
    },
    1
  );
  if (res.status === 404 || !res.ok) return null;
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
  await fetchWithTimeout(
    `${env.supabaseUrl}/storage/v1/object/${encodeURIComponent(AVATARS_BUCKET)}/${encodedPath}`,
    {
      method: 'DELETE',
      headers: authHeaders(),
    }
  );
}
