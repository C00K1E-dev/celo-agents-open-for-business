import type { VercelRequest, VercelResponse } from '@vercel/node';

import { getLabsSupabase } from './_shared/supabase.js';
import { ownedIndexedAgents } from './_shared/erc8004Index.js';
import { checkRateLimit } from './_shared/ratelimit.js';
import {
  chainSupported,
  hydrateOnchainAgent,
  ONCHAIN_CHAINS,
  ownedTokenIds,
  recentAgentRows,
  stillOwnedBy,
  type OnchainAgentRow,
} from './_shared/onchainAgents.js';

/**
 * Fallback for when 8004scan is down: ERC-8004 agents read from the registry itself.
 *
 *   GET /api/onchain-agents?owner=0x…            agents a wallet holds on Celo, BNB Chain and Robinhood Chain
 *                                                (BNB Chain: recent registrations plus ones this Hub recorded)
 *   GET /api/onchain-agents?ids=42220:10282,56:320743   specific agents
 *   GET /api/onchain-agents?recent=42220&limit=24      newest agents on a chain (recent=all: every chain)
 *
 * Public read-only data. No keys, no wallet signatures.
 */

function json(res: VercelResponse, status: number, body: unknown, cache = 'public, max-age=30, s-maxage=30') {
  res.status(status).setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', cache);
  return res.end(JSON.stringify(body));
}

function one(v: unknown): string {
  return Array.isArray(v) ? String(v[0] ?? '') : typeof v === 'string' ? v : '';
}

/** Agents this Hub already saw the wallet register (written by /api/labs-erc8004-attach). */
async function hubKnownTokenIds(owner: string): Promise<Map<number, string[]>> {
  const out = new Map<number, string[]>();
  try {
    const supa = getLabsSupabase();
    if (!supa) return out;
    const { data } = await supa.from('labs_erc8004_attachments').select('erc8004_id').ilike('wallet', owner).limit(60);
    for (const row of data ?? []) {
      const [chain, , token] = String((row as { erc8004_id?: string }).erc8004_id ?? '').split(':');
      const chainId = Number(chain);
      if (token && /^\d+$/.test(token) && chainSupported(chainId)) out.set(chainId, [...(out.get(chainId) ?? []), token]);
    }
  } catch {
    /* database unavailable: the on-chain sources still run */
  }
  return out;
}

async function hydrateAll(refs: Array<{ chainId: number; tokenId: string }>): Promise<OnchainAgentRow[]> {
  const rows = await Promise.all(refs.map((r) => hydrateOnchainAgent(r.chainId, r.tokenId)));
  return rows.filter((r): r is OnchainAgentRow => r !== null);
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method === 'OPTIONS') return json(res, 204, '');
  if (req.method !== 'GET') return json(res, 405, { ok: false, error: 'method_not_allowed' }, 'no-store');

  const ip = String(req.headers?.['x-forwarded-for'] || '').split(',')[0]!.trim() || 'unknown';
  const rl = checkRateLimit({ key: `onchain-agents:${ip}`, limit: 60, windowMs: 60_000 });
  if (!rl.allowed) return json(res, 429, { ok: false, error: 'rate_limited' }, 'no-store');

  const owner = one(req.query?.owner).trim();
  const ids = one(req.query?.ids).trim();
  const recent = Number(one(req.query?.recent));
  const limit = Math.min(Math.max(Number(one(req.query?.limit)) || 24, 1), 40);

  if (owner) {
    if (!/^0x[a-fA-F0-9]{40}$/.test(owner)) return json(res, 400, { ok: false, error: 'bad_owner' }, 'no-store');
    const known = await hubKnownTokenIds(owner);
    const perChain = await Promise.all(
      Object.keys(ONCHAIN_CHAINS).map(async (key) => {
        const chainId = Number(key);
        const found = await ownedTokenIds(chainId, owner);
        const merged = Array.from(new Set([...found, ...(known.get(chainId) ?? [])]));
        const held = await stillOwnedBy(chainId, owner, merged);
        return held.map((tokenId) => ({ chainId, tokenId }));
      }),
    );
    const refs = perChain.flat().slice(0, 40);
    const live = await hydrateAll(refs);
    let indexed: OnchainAgentRow[] = [];
    try {
      const supa = getLabsSupabase();
      if (supa) indexed = await ownedIndexedAgents(supa, owner);
    } catch {
      /* index optional */
    }
    const seen = new Set(live.map((r) => r.agent_id));
    return json(res, 200, { ok: true, source: 'onchain', agents: [...live, ...indexed.filter((r) => !seen.has(r.agent_id))] });
  }

  if (ids) {
    const refs = ids
      .split(',')
      .slice(0, 12)
      .map((s) => s.split(':'))
      .filter((p) => p.length === 2 && /^\d+$/.test(p[0]!) && chainSupported(Number(p[0])))
      .map((p) => ({ chainId: Number(p[0]), tokenId: p[1]! }));
    return json(res, 200, { ok: true, source: 'onchain', agents: await hydrateAll(refs) });
  }

  const recentRaw = one(req.query?.recent).trim();
  if (recentRaw === 'all') {
    const chains = Object.keys(ONCHAIN_CHAINS).map(Number);
    return json(res, 200, { ok: true, source: 'onchain', agents: await recentAgentRows(chains, Math.min(limit, 16)) });
  }

  if (Number.isFinite(recent) && chainSupported(recent)) {
    return json(res, 200, { ok: true, source: 'onchain', agents: await recentAgentRows([recent], limit) });
  }

  return json(res, 400, { ok: false, error: 'owner_ids_or_recent_required' }, 'no-store');
}
