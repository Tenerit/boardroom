import { createHmac, timingSafeEqual } from 'node:crypto';

export const sign = (secret, text) => createHmac('sha256', secret).update(text).digest('hex');

export function isSigned(secret, text, signature) {
  const expected = Buffer.from(sign(secret, text));
  const given = Buffer.from(String(signature ?? ''));
  if (given.length !== expected.length) return false;
  return timingSafeEqual(given, expected);
}
