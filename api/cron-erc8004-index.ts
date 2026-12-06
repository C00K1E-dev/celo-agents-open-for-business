import type { VercelRequest, VercelResponse } from '@vercel/node';

import { isCronAuthorized } from './_shared/cronAuth.js';
import { getLabsSupabase } from './_shared/supabase.js';
import { runIndexStep } from './_shared/erc8004Index.js';
import { chainSupported, ONCHAIN_CHAINS } from './_shared/onchainAgents.js';

/**
 * GET /api/cron-erc8004-index
 *
 * Keeps our own index of ERC-8004 agents up to date (marketplace fallback when 8004scan is down).
 * Each call does a bounded amount of work per chain: pick up new registrations, then read older agents newest first.
 * Auth: CRON_SECRET Bearer / ?secret= / x-cron-secret.
 *
 * Query: chain=56 (one chain), budgetMs=20000, batch=300
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!isCronAuthorized(req)) return res.status(401).json({ ok: false, error: 'unauthorized' });
  const supa = getLabsSupabase();
  if (!supa) return res.status(503).json({ ok: false, error: 'database_unavailable' });

  const pick = (v: unknown) => (Array.isArray(v) ? String(v[0] ?? '') : typeof v === 'string' ? v : '');
  const one = Number(pick(req.query.chain));
  const chains = Number.isFinite(one) && one > 0 ? (chainSupported(one) ? [one] : []) : Object.keys(ONCHAIN_CHAINS).map(Number);
  const budgetMs = Math.min(Math.max(Number(pick(req.query.budgetMs)) || 20_000, 3_000), 60_000);
  const batch = Math.min(Math.max(Number(pick(req.query.batch)) || 300, 10), 1_000);

  const reports = await Promise.all(chains.map((c) => runIndexStep(supa, c, { budgetMs, batch })));
  return res.status(200).json({ ok: true, reports });
}
