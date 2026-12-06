import { timingSafeEqual } from 'node:crypto';
import type { VercelRequest } from '@vercel/node';

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** True when the request carries CRON_SECRET in X-Cron-Secret or as a Bearer token. Fails closed when unset. */
export function isCronAuthorized(req: VercelRequest): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const h = req.headers ?? {};
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';
  const bearer = first(h.authorization).replace(/^Bearer\s+/i, '');
  const candidates = [first(h['x-cron-secret']), bearer].filter(Boolean);
  return candidates.some((c) => safeEqual(c, secret));
}
