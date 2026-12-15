import { createHmac, timingSafeEqual } from 'crypto';

/*
 * One person, one poster: cards are grouped by a keyed hash of the email, so
 * the address itself is never stored. The same secret signs the private link
 * that lets the owner of that inbox pick which of their cards is public.
 * Changing the secret breaks old links and stops old cards from matching.
 */
const secret = () => {
  const s = process.env.CARD_SECRET || process.env.CLOUDINARY_API_SECRET;
  if (!s) throw new Error('Set CARD_SECRET or CLOUDINARY_API_SECRET');
  return s;
};
const mac = (label: string, v: string) => createHmac('sha256', secret()).update(`${label}:${v}`).digest('hex');
const LINK_TTL = 24 * 60 * 60 * 1000;

export const cleanEmail = (v: unknown): string | null => {
  if (typeof v !== 'string') return null;
  const s = v.trim();
  return s.length <= 254 && /^[^\s@<>"',;:]+@[^\s@<>"',;:]+\.[^\s@<>"',;:]{2,}$/.test(s) ? s : null;
};

// a+tag@ and dots in Gmail reach the same inbox, so they count as the same person
export const emailHash = (email: string): string => {
  const at = email.lastIndexOf('@');
  const host = email.slice(at + 1).toLowerCase().replace(/^googlemail\.com$/, 'gmail.com');
  let user = email.slice(0, at).toLowerCase().replace(/(.)\+.*$/, '$1');
  if (host === 'gmail.com') user = user.replace(/\./g, '');
  return mac('email', `${user}@${host}`);
};

export const signManage = (h: string): string => {
  const body = `${h}.${(Date.now() + LINK_TTL).toString(36)}`;
  return `${body}.${mac('manage', body)}`;
};

// The email hash a link was made for, or null when it is wrong or expired
export const readManage = (token: unknown): string | null => {
  if (typeof token !== 'string') return null;
  const m = token.match(/^([0-9a-f]{64})\.([0-9a-z]{1,12})\.([0-9a-f]{64})$/);
  if (!m || parseInt(m[2], 36) < Date.now()) return null;
  return timingSafeEqual(Buffer.from(m[3]), Buffer.from(mac('manage', `${m[1]}.${m[2]}`))) ? m[1] : null;
};
