import crypto from 'node:crypto';
import express from 'express';
import {
  deleteAvatarObject,
  sbUpdate,
  uploadAvatarObject,
} from '../data/supabaseClient.js';
import { type DbUserRow, participantCodeOf } from '../data/supabaseStore.js';
import { detectImageFormat } from '../lib/validation.js';

export const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

export const avatarRawParser = express.raw({
  type: '*/*',
  limit: MAX_AVATAR_BYTES + 1024,
});

export async function saveAvatarForUser(
  user: DbUserRow,
  body: Buffer
): Promise<{ error?: { status: number; message: string } }> {
  if (!Buffer.isBuffer(body) || body.length === 0) {
    return { error: { status: 400, message: 'No image payload received.' } };
  }
  if (body.length > MAX_AVATAR_BYTES) {
    return { error: { status: 413, message: 'Image exceeds maximum allowed size of 5 MB.' } };
  }
  const detected = detectImageFormat(body);
  if (!detected) {
    return {
      error: {
        status: 400,
        message: 'Invalid or unsupported image content. Only valid JPG, PNG, or WEBP images are accepted.',
      },
    };
  }

  const code = participantCodeOf(user).replace(/[^a-zA-Z0-9_-]/g, '');
  const randomSuffix = crypto.randomBytes(12).toString('hex');
  const storagePath = `${user.role}/${code}-${randomSuffix}.${detected.ext}`;

  await uploadAvatarObject(storagePath, body, detected.mimeType);
  if (user.avatar_storage_path && user.avatar_storage_path !== storagePath) {
    await deleteAvatarObject(user.avatar_storage_path).catch(() => {});
  }

  await sbUpdate('users', `user_id=eq.${user.user_id}`, {
    avatar_storage_path: storagePath,
    avatar_mime_type: detected.mimeType,
    avatar_updated_at: new Date().toISOString(),
    has_custom_avatar: true,
  });

  return {};
}
