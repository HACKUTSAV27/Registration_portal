export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const DISPOSABLE_EMAIL_DOMAINS = new Set([
  '10minutemail.com',
  '10minutemail.net',
  'dispostable.com',
  'fakeinbox.com',
  'getnada.com',
  'guerrillamail.com',
  'guerrillamail.info',
  'guerrillamail.net',
  'guerrillamail.org',
  'maildrop.cc',
  'mailinator.com',
  'mintemail.com',
  'sharklasers.com',
  'temp-mail.org',
  'tempmail.com',
  'throwawaymail.com',
  'trashmail.com',
  'yopmail.com',
]);

export function isDisposableEmail(email: string): boolean {
  const domain = String(email || '').trim().toLowerCase().split('@')[1] || '';
  return DISPOSABLE_EMAIL_DOMAINS.has(domain);
}

/**
 * Basic heuristic guard against dummy/bot payloads (control bytes, repeated filler chars,
 * and symbol/digit-only strings in name or message fields).
 */
export function detectSpamText(
  raw: string,
  options: { minLetters?: number; maxRepeatRun?: number } = {}
): string | null {
  const text = String(raw || '').trim();
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(text)) {
    return 'Input contains invalid control characters.';
  }
  const maxRepeat = options.maxRepeatRun ?? 10;
  const repeatRegex = new RegExp(`(.)\\1{${maxRepeat},}`, 'i');
  if (repeatRegex.test(text)) {
    return 'Input looks like repeated filler text.';
  }
  const minLetters = options.minLetters ?? 0;
  if (minLetters > 0) {
    const letterCount = (text.match(/[a-zA-Z]/g) || []).length;
    if (letterCount < minLetters) {
      return `Input must contain at least ${minLetters} alphabetic characters.`;
    }
  }
  return null;
}

export function sanitizeHttpUrl(raw: unknown, maxLen = 300): string | null {
  if (raw === undefined || raw === null) return '';
  const trimmed = String(raw).trim();
  if (!trimmed) return '';
  if (trimmed.length > maxLen) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function cleanText(raw: unknown, maxLen: number): string {
  return String(raw ?? '').trim().slice(0, maxLen);
}

export function normalizeEmail(raw: unknown): string | null {
  const email = String(raw ?? '').trim().toLowerCase();
  return EMAIL_REGEX.test(email) && email.length <= 255 ? email : null;
}

export function detectImageFormat(
  buf: Buffer
): { mimeType: 'image/jpeg' | 'image/png' | 'image/webp'; ext: 'jpg' | 'png' | 'webp' } | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mimeType: 'image/jpeg', ext: 'jpg' };
  }
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { mimeType: 'image/png', ext: 'png' };
  }
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mimeType: 'image/webp', ext: 'webp' };
  }
  return null;
}
