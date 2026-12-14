import { timingSafeEqual } from 'crypto';

// Constant-time check of an "Authorization: Bearer <ADMIN_TOKEN>" header.
export const tokenOk = (header: string | undefined): boolean => {
  const expected = process.env.ADMIN_TOKEN;
  if (!expected || !header?.startsWith('Bearer ')) return false;
  const a = Buffer.from(header.slice(7));
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
};
