import crypto from 'node:crypto';
import { env } from '../config/env.js';

export type RazorpayMode = 'test' | 'live';

export interface RazorpayOrderResponse {
  id: string;
  entity: 'order';
  amount: number;
  amount_paid: number;
  amount_due: number;
  currency: string;
  receipt: string;
  status: string;
  notes?: Record<string, string>;
}

export interface RazorpayPaymentResponse {
  id: string;
  entity: 'payment';
  amount: number;
  currency: string;
  status: 'created' | 'authorized' | 'captured' | 'refunded' | 'failed';
  order_id: string | null;
  method?: string;
  email?: string;
  contact?: string;
}

export function isRazorpayConfigured(): boolean {
  return Boolean(env.razorpayKeyId && env.razorpayKeySecret);
}

export function getRazorpayMode(): RazorpayMode {
  return env.razorpayKeyId.startsWith('rzp_test_') ? 'test' : 'live';
}

function getAuthHeader(): string {
  return `Basic ${Buffer.from(`${env.razorpayKeyId}:${env.razorpayKeySecret}`, 'utf8').toString('base64')}`;
}

export async function createRazorpayOrder(params: {
  amountInRupees: number;
  currency?: string;
  receipt: string;
  notes?: Record<string, string>;
}): Promise<RazorpayOrderResponse> {
  if (!isRazorpayConfigured()) {
    throw new Error('Razorpay is not configured on this server.');
  }

  const amountPaise = Math.round(params.amountInRupees * 100);
  if (!Number.isInteger(amountPaise) || amountPaise < 100) {
    throw new Error('Order amount must be at least ₹1.00 (100 paise).');
  }

  const res = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: getAuthHeader(),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: amountPaise,
      currency: params.currency || 'INR',
      receipt: params.receipt.slice(0, 40),
      notes: params.notes || {},
    }),
    signal: AbortSignal.timeout(12_000),
  });

  if (!res.ok) {
    let message = `Razorpay order creation failed (${res.status}).`;
    try {
      const errBody = (await res.json()) as { error?: { description?: string } };
      if (errBody.error?.description) {
        message = errBody.error.description;
      }
    } catch {
      // keep default error message
    }
    throw new Error(message);
  }

  return (await res.json()) as RazorpayOrderResponse;
}

export async function fetchRazorpayPayment(paymentId: string): Promise<RazorpayPaymentResponse> {
  if (!isRazorpayConfigured()) {
    throw new Error('Razorpay is not configured on this server.');
  }
  const safeId = encodeURIComponent(paymentId.trim());
  const res = await fetch(`https://api.razorpay.com/v1/payments/${safeId}`, {
    method: 'GET',
    headers: {
      Authorization: getAuthHeader(),
    },
    signal: AbortSignal.timeout(12_000),
  });

  if (!res.ok) {
    let message = `Razorpay payment lookup failed (${res.status}).`;
    try {
      const errBody = (await res.json()) as { error?: { description?: string } };
      if (errBody.error?.description) {
        message = errBody.error.description;
      }
    } catch {
      // keep default error message
    }
    throw new Error(message);
  }

  return (await res.json()) as RazorpayPaymentResponse;
}

function timingSafeHexEqual(expectedHex: string, receivedHex: string): boolean {
  const a = Buffer.from(expectedHex, 'utf8');
  const b = Buffer.from(receivedHex, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function verifyRazorpayPaymentSignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
}): boolean {
  if (!env.razorpayKeySecret) return false;
  const payload = `${params.orderId}|${params.paymentId}`;
  const expected = crypto
    .createHmac('sha256', env.razorpayKeySecret)
    .update(payload, 'utf8')
    .digest('hex');
  return timingSafeHexEqual(expected, params.signature.trim());
}

export function verifyRazorpayWebhookSignature(rawBody: Buffer, signature: string): boolean {
  if (!env.razorpayWebhookSecret) return false;
  const expected = crypto
    .createHmac('sha256', env.razorpayWebhookSecret)
    .update(rawBody)
    .digest('hex');
  return timingSafeHexEqual(expected, signature.trim());
}
