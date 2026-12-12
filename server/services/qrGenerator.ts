import QRCode from 'qrcode';

export interface QrRenderOptions {
  width?: number;
  darkColor?: string;
  lightColor?: string;
}

const DEFAULT_WIDTH = 512;
const MIN_WIDTH = 128;
const MAX_WIDTH = 1024;
const DEFAULT_DARK_COLOR = '#050506';
const DEFAULT_LIGHT_COLOR = '#D8D2C5';

function clampWidth(width?: number): number {
  if (typeof width !== 'number' || !Number.isFinite(width)) return DEFAULT_WIDTH;
  return Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.round(width)));
}

/**
 * Renders a compact signed ticket token as a high-contrast PNG buffer
 * with a 3-module quiet zone for fast volunteer camera scanning.
 */
export async function generateTicketQrPngBuffer(
  qrPayload: string,
  options: number | QrRenderOptions = DEFAULT_WIDTH
): Promise<Buffer> {
  const opts = typeof options === 'number' ? { width: options } : options;
  return QRCode.toBuffer(qrPayload, {
    type: 'png',
    width: clampWidth(opts.width),
    margin: 3,
    errorCorrectionLevel: 'M',
    color: {
      dark: opts.darkColor || DEFAULT_DARK_COLOR,
      light: opts.lightColor || DEFAULT_LIGHT_COLOR,
    },
  });
}

/**
 * Renders a compact signed ticket token as a base64 PNG Data URL.
 */
export async function generateTicketQrDataUrl(
  qrPayload: string,
  options: number | QrRenderOptions = DEFAULT_WIDTH
): Promise<string> {
  const opts = typeof options === 'number' ? { width: options } : options;
  return QRCode.toDataURL(qrPayload, {
    width: clampWidth(opts.width),
    margin: 3,
    errorCorrectionLevel: 'M',
    color: {
      dark: opts.darkColor || DEFAULT_DARK_COLOR,
      light: opts.lightColor || DEFAULT_LIGHT_COLOR,
    },
  });
}
