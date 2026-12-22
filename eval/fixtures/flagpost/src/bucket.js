import { createHash } from 'node:crypto';

// A user's position in a rollout, 0 to 99.
export function bucketOf(flag, userId) {
  const digest = createHash('md5').update(String(userId)).digest();
  return digest.readUInt32BE(0) % 100;
}
