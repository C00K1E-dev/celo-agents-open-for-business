import type { SupabaseClient } from '@supabase/supabase-js';

import {
  inferCategoryFromOasf,
  isGenericScanAgentDescription,
  isGenericScanAgentName,
  parseOasf,
} from './oasf.js';
import { findMaxId, hydrateDetailed, ONCHAIN_CHAINS, type OnchainAgentRow } from './onchainAgents.js';

/**
 * Our own index of ERC-8004 agents. The marketplace reads it when 8004scan is unavailable.
 *
 * Every registered agent is kept. Quality only decides ORDER: placeholder names, one-word descriptions and numbered
 * bot series sort last, so real agents lead while everything stays reachable by paging, search and owner lookup.
 *
 * Token ids are sequential, so there is no log scan: find the newest id, read agents newest to oldest, and keep a
 * cursor. Each run also picks up anything registered since the last run.
 */

/** Below this a description is treated as low quality (it still gets listed, just later). */
export const MIN_DESCRIPTION_CHARS = 30;
const LOW_QUALITY_PENALTY = 10;
const UNREADABLE_RANK = -20;
const MAX_DESCRIPTION_STORED = 400;
const MAX_URL_STORED = 300;

export type IndexedClass = {
  rank: number;
  category: string;
  x402: boolean;
};

/** Rank an agent (higher is better) and pick its shelf. Never excludes anything. */
export function classifyAgent(row: OnchainAgentRow): IndexedClass {
  const name = (row.name || '').trim();
  const desc = (row.description || '').trim();
  const oasf = parseOasf(row);
  const numberedSeries = /\s#\d+$/.test(name) && desc.length < 80;
  const placeholder =
    !name || /^agent\s*#?\d*$/i.test(name) || (isGenericScanAgentName(name) && isGenericScanAgentDescription(desc));
  let rank =
    (row.mcp_server || row.a2a_endpoint ? 2 : 0) +
    (row.agent_url ? 1 : 0) +
    (oasf.skills.length ? 1 : 0) +
    (row.x402_supported ? 1 : 0) +
    (row.image_url ? 1 : 0);
  if (placeholder || numberedSeries || desc.length < MIN_DESCRIPTION_CHARS) rank -= LOW_QUALITY_PENALTY;
  return { rank, category: inferCategoryFromOasf(oasf, name, desc), x402: !!row.x402_supported };
}

type Rec = {
  chain_id: number;
  token_id: number;
  owner: string | null;
  name: string;
  description: string | null;
  image_url: string | null;
  category: string | null;
  rank: number;
  x402: boolean;
  mcp: string | null;
  a2a: string | null;
  web: string | null;
  skills: string[] | null;
  domains: string[] | null;
};

const clip = (v: string | null | undefined, n: number) => (v ? v.slice(0, n) : null);
const shortUrl = (v: string | null | undefined) => (v && !v.startsWith('data:') && v.length <= MAX_URL_STORED ? v : null);

export function rowToRecord(row: OnchainAgentRow, c: IndexedClass): Rec {
  const oasf = parseOasf(row);
  return {
    chain_id: row.chain_id,
    token_id: Number(row.token_id),
    owner: row.owner_address,
    name: clip(row.name, 120) || `Agent #${row.token_id}`,
    description: clip(row.description, MAX_DESCRIPTION_STORED),
    image_url: shortUrl(row.image_url),
    category: c.category,
    rank: c.rank,
    x402: c.x402,
    mcp: shortUrl(row.mcp_server),
    a2a: shortUrl(row.a2a_endpoint),
    web: shortUrl(row.agent_url),
    skills: oasf.skills.length ? oasf.skills.slice(0, 12) : null,
    domains: oasf.domains.length ? oasf.domains.slice(0, 12) : null,
  };
}

/** Rebuild the scan-style row the marketplace code understands. */
export function recordToRow(r: Rec): OnchainAgentRow {
  const protocols = [r.mcp ? 'MCP' : '', r.a2a ? 'A2A' : '', r.skills || r.domains ? 'OASF' : '', r.web ? 'WEB' : ''].filter(Boolean);
  return {
    agent_id: `${r.chain_id}:${r.token_id}`,
    token_id: String(r.token_id),
    chain_id: r.chain_id,
    name: r.name,
    description: r.description,
    image_url: r.image_url,
    owner_address: r.owner,
    x402_supported: r.x402,
    supported_protocols: protocols,
    services: r.skills || r.domains ? { oasf: { skills: r.skills ?? [], domains: r.domains ?? [] } } : null,
    mcp_server: r.mcp,
    a2a_endpoint: r.a2a,
    agent_url: r.web,
    updated_at: null,
    is_testnet: false,
  };
}

const COLUMNS = 'chain_id, token_id, owner, name, description, image_url, category, rank, x402, mcp, a2a, web, skills, domains';

type State = {
  chain_id: number;
  max_id: number;
  cursor_id: number;
  retry_ids: number[];
  indexed_count: number;
};

export type StepReport = {
  chainId: number;
  skipped?: 'locked';
  maxId: number;
  cursor: number;
  processed: number;
  stored: number;
  retrying: number;
  error?: string;
};

async function pool<T>(items: T[], size: number, fn: (x: T) => Promise<void>, stop: () => boolean): Promise<void> {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (next < items.length && !stop()) await fn(items[next++]!);
    }),
  );
}

/** One bounded unit of indexing work for a chain. Safe to call repeatedly; a lock stops overlapping runs. */
export async function runIndexStep(
  supa: SupabaseClient,
  chainId: number,
  opts: { budgetMs?: number; batch?: number } = {},
): Promise<StepReport> {
  const started = Date.now();
  const budgetMs = opts.budgetMs ?? 20_000;
  const batch = opts.batch ?? 300;

  await supa.from('erc8004_index_state').upsert({ chain_id: chainId }, { onConflict: 'chain_id', ignoreDuplicates: true });
  const now = new Date();
  const lockUntil = new Date(now.getTime() + budgetMs + 60_000).toISOString();
  const { data: locked } = await supa
    .from('erc8004_index_state')
    .update({ locked_until: lockUntil })
    .eq('chain_id', chainId)
    .or(`locked_until.is.null,locked_until.lt.${now.toISOString()}`)
    .select('chain_id, max_id, cursor_id, retry_ids, indexed_count');
  const state = (locked?.[0] ?? null) as State | null;
  if (!state) return { chainId, skipped: 'locked', maxId: 0, cursor: 0, processed: 0, stored: 0, retrying: 0 };

  let error: string | undefined;
  let maxId = Number(state.max_id) || 0;
  let cursor = Number(state.cursor_id) || 0;
  let retry = (state.retry_ids ?? []).map(Number);
  let stored = 0;
  let processed = 0;

  try {
    const newMax = await findMaxId(chainId, maxId);
    const firstRun = maxId === 0;
    const fresh: number[] = [];
    if (firstRun) cursor = newMax;
    else for (let id = maxId + 1; id <= newMax; id++) fresh.push(id);

    const down: number[] = [];
    for (let id = cursor; id >= 1 && fresh.length + retry.length + down.length < batch; id--) down.push(id);

    const work = [...fresh, ...retry, ...down];
    const done = new Set<number>();
    const failed = new Set<number>();
    const pending: Rec[] = [];
    const flush = async () => {
      if (!pending.length) return;
      const rows = pending.splice(0, pending.length);
      const { error: upErr } = await supa.from('erc8004_agents').upsert(rows, { onConflict: 'chain_id,token_id' });
      if (upErr) throw new Error(upErr.message);
      stored += rows.length;
    };

    await pool(
      work,
      ONCHAIN_CHAINS[chainId]?.concurrency ?? 8,
      async (id) => {
        const r = await hydrateDetailed(chainId, id);
        done.add(id);
        if (r.status === 'error') failed.add(id);
        else if (r.status === 'ok') {
          pending.push(rowToRecord(r.row, classifyAgent(r.row)));
        } else if (r.status === 'unreadable') {
          // The agent exists but its record is unreachable: still list it, last.
          pending.push({
            chain_id: chainId,
            token_id: id,
            owner: r.owner,
            name: `Agent #${id}`,
            description: null,
            image_url: null,
            category: 'other',
            rank: UNREADABLE_RANK,
            x402: false,
            mcp: null,
            a2a: null,
            web: null,
            skills: null,
            domains: null,
          });
        }
        if (pending.length >= 100) await flush();
        processed++;
      },
      () => Date.now() - started > budgetMs,
    );
    await flush();

    // Advance only over what was actually attempted.
    const freshDone = fresh.filter((id) => done.has(id));
    if (firstRun) maxId = newMax;
    else if (freshDone.length === fresh.length) maxId = newMax;
    else maxId = freshDone.length ? Math.max(...freshDone) : maxId;
    const downDone = down.filter((id) => done.has(id));
    if (down.length && downDone.length) cursor = Math.min(...downDone) - 1;
    const carried = retry.filter((id) => !done.has(id));
    retry = Array.from(new Set([...carried, ...failed])).slice(-500);
    // A chain that is mostly failing should not burn through the backlog: retry the same slice next run.
    if (down.length && failed.size > Math.max(10, processed * 0.4)) cursor = Math.max(...down);
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }

  await supa
    .from('erc8004_index_state')
    .update({
      max_id: maxId,
      cursor_id: Math.max(cursor, 0),
      retry_ids: retry,
      indexed_count: Number(state.indexed_count) + stored,
      last_error: error ?? null,
      locked_until: null,
      updated_at: new Date().toISOString(),
    })
    .eq('chain_id', chainId);

  return { chainId, maxId, cursor: Math.max(cursor, 0), processed, stored, retrying: retry.length, error };
}

export type IndexQuery = {
  chainIds?: number[];
  category?: string;
  q?: string;
  limit: number;
  offset: number;
};

/** Read agents back out: best first, newest first within a quality tier. Nothing is filtered out. */
export async function queryIndexedAgents(
  supa: SupabaseClient,
  opts: IndexQuery,
): Promise<{ rows: OnchainAgentRow[]; total: number }> {
  let query = supa.from('erc8004_agents').select(COLUMNS, { count: 'planned' });
  if (opts.chainIds?.length) query = query.in('chain_id', opts.chainIds);
  if (opts.category && opts.category !== 'all') query = query.eq('category', opts.category);
  for (const w of (opts.q ?? '').toLowerCase().split(/\s+/).filter((x) => x.length > 1).slice(0, 4)) {
    const t = w.replace(/[%_,()*]/g, '');
    if (t) query = query.or(`name.ilike.%${t}%,description.ilike.%${t}%`);
  }
  const { data, count, error } = await query
    .order('rank', { ascending: false })
    .order('token_id', { ascending: false })
    .range(opts.offset, opts.offset + opts.limit - 1);
  if (error) throw new Error(error.message);
  return { rows: ((data ?? []) as unknown as Rec[]).map(recordToRow), total: count ?? 0 };
}

export async function ownedIndexedAgents(supa: SupabaseClient, owner: string): Promise<OnchainAgentRow[]> {
  const { data } = await supa.from('erc8004_agents').select(COLUMNS).ilike('owner', owner).limit(100);
  return ((data ?? []) as unknown as Rec[]).map(recordToRow);
}
