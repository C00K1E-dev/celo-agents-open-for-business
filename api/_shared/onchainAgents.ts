import zlib from 'node:zlib';

import { sanitizeHttpsUrl } from './urlSafety.js';

/**
 * Read ERC-8004 agents straight from the chain when 8004scan is unavailable.
 * Token ids come from a block explorer (Blockscout); the record itself is read from the registry's tokenURI.
 */

export const ERC8004_REGISTRY = '0x8004A169FB4a3325136EB29fA0ceB6D2e539a432';

type ChainCfg = {
  rpc: string;
  /** Other public nodes for plain eth_call reads; the indexer spreads load across them and fails over on errors. */
  alt?: string[];
  /** Parallel reads the indexer may run against this chain's public nodes. */
  concurrency: number;
  /** Blockscout host that lists a wallet's NFTs. Null when none can be used from a server. */
  explorer: string | null;
  /** RPC that serves eth_getLogs, with its largest allowed block range. */
  logs: { rpc: string; maxRange: number; lookback: number };
};

export const ONCHAIN_CHAINS: Record<number, ChainCfg> = {
  42220: {
    rpc: 'https://forno.celo.org',
    alt: ['https://celo.drpc.org', 'https://celo-json-rpc.stakely.io', 'https://rpc.ankr.com/celo', 'https://celo.api.onfinality.io/public'],
    concurrency: 5,
    explorer: 'https://celo.blockscout.com',
    logs: { rpc: 'https://forno.celo.org', maxRange: 10_000, lookback: 0 },
  },
  // BNB Chain: no usable explorer API and public RPCs cap eth_getLogs at about 10,000 blocks, so only about the last day is scanned.
  56: {
    rpc: 'https://bsc-dataseed.binance.org',
    alt: ['https://bsc-rpc.publicnode.com', 'https://bsc.publicnode.com', 'https://bsc-dataseed1.binance.org', 'https://bsc-dataseed2.binance.org'],
    concurrency: 12,
    explorer: null,
    logs: { rpc: 'https://bsc-rpc.publicnode.com', maxRange: 10_000, lookback: 200_000 },
  },
  // Robinhood Chain: Blockscout sits behind a bot challenge, but its RPC allows 10M-block log queries.
  4663: {
    rpc: 'https://rpc.mainnet.chain.robinhood.com',
    concurrency: 14,
    explorer: null,
    logs: { rpc: 'https://rpc.mainnet.chain.robinhood.com', maxRange: 10_000_000, lookback: Number.POSITIVE_INFINITY },
  },
};

/** Row shape the Hub's scan feed already understands (subset of 8004scan's agent JSON). */
export type OnchainAgentRow = {
  agent_id: string;
  token_id: string;
  chain_id: number;
  name: string;
  description: string | null;
  image_url: string | null;
  owner_address: string | null;
  x402_supported: boolean;
  supported_protocols: string[];
  services: { oasf?: { skills: string[]; domains: string[] } } | null;
  mcp_server: string | null;
  a2a_endpoint: string | null;
  agent_url: string | null;
  updated_at: null;
  is_testnet: false;
};

const MAX_URI_CHARS = 200_000;

/** Decode an agentURI that is a data: URI (plain, base64, optionally gzip). Returns parsed JSON or null. */
export function decodeDataUri(uri: string): Record<string, unknown> | null {
  if (!uri.startsWith('data:') || uri.length > MAX_URI_CHARS) return null;
  const comma = uri.indexOf(',');
  if (comma < 0) return null;
  const meta = uri.slice(5, comma);
  const body = uri.slice(comma + 1);
  try {
    let buf = meta.includes('base64') ? Buffer.from(body, 'base64') : Buffer.from(decodeURIComponent(body), 'utf8');
    if (meta.includes('gzip')) buf = zlib.gunzipSync(buf, { maxOutputLength: 2_000_000 });
    const parsed = JSON.parse(buf.toString('utf8'));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

type Svc = { name?: unknown; endpoint?: unknown; skills?: unknown; domains?: unknown };

function strList(v: unknown): string[] {
  return Array.isArray(v) ? v.map((x) => String(x)).filter(Boolean) : [];
}

/** Turn a registration file (wizard `services` shape or the older `endpoints` shape) into a scan-style row. */
export function registrationToRow(
  meta: Record<string, unknown>,
  ctx: { chainId: number; tokenId: string; owner: string | null },
): OnchainAgentRow {
  const list: Svc[] = [
    ...(Array.isArray(meta.services) ? (meta.services as Svc[]) : []),
    ...(Array.isArray(meta.endpoints) ? (meta.endpoints as Svc[]) : []),
  ];
  const find = (n: string) => list.find((s) => String(s?.name ?? '').toLowerCase() === n);
  const oasf = find('oasf');
  const mcp = sanitizeHttpsUrl(find('mcp')?.endpoint);
  const a2a = sanitizeHttpsUrl(find('a2a')?.endpoint);
  const web = sanitizeHttpsUrl(list.find((s) => ['custom', 'web'].includes(String(s?.name ?? '').toLowerCase()))?.endpoint);
  const protocols = Array.from(
    new Set(list.map((s) => String(s?.name ?? '').toUpperCase()).filter((n) => ['MCP', 'A2A', 'OASF', 'WEB'].includes(n))),
  );
  const image = sanitizeHttpsUrl(meta.image);
  return {
    agent_id: `${ctx.chainId}:${ctx.tokenId}`,
    token_id: ctx.tokenId,
    chain_id: ctx.chainId,
    name: typeof meta.name === 'string' && meta.name.trim() ? meta.name.trim().slice(0, 120) : `Agent #${ctx.tokenId}`,
    description: typeof meta.description === 'string' ? meta.description.slice(0, 2000) : null,
    image_url: image,
    owner_address: ctx.owner,
    x402_supported: meta.x402support === true || meta.x402Support === true,
    supported_protocols: protocols,
    services: oasf ? { oasf: { skills: strList(oasf.skills), domains: strList(oasf.domains) } } : null,
    mcp_server: mcp,
    a2a_endpoint: a2a,
    agent_url: web,
    updated_at: null,
    is_testnet: false,
  };
}

export function chainSupported(chainId: number): boolean {
  return Object.prototype.hasOwnProperty.call(ONCHAIN_CHAINS, chainId);
}

const UA = { 'content-type': 'application/json', 'user-agent': 'SmartSentinelsHub/1.0' };

async function rpcCall(chainId: number, data: string): Promise<string | null> {
  const res = await fetch(ONCHAIN_CHAINS[chainId]!.rpc, {
    method: 'POST',
    headers: UA,
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to: ERC8004_REGISTRY, data }, 'latest'] }),
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) return null;
  const j = (await res.json()) as { result?: string };
  return typeof j.result === 'string' && j.result !== '0x' ? j.result : null;
}

const word = (n: bigint) => n.toString(16).padStart(64, '0');

function decodeString(hex: string): string {
  const b = Buffer.from(hex.slice(2), 'hex');
  const len = Number(BigInt('0x' + b.subarray(32, 64).toString('hex')));
  return b.subarray(64, 64 + len).toString('utf8');
}

/** Read one agent from the registry. Null when the token does not exist or its record cannot be read. */
export async function hydrateOnchainAgent(chainId: number, tokenId: string): Promise<OnchainAgentRow | null> {
  if (!chainSupported(chainId) || !/^\d{1,18}$/.test(tokenId)) return null;
  const id = BigInt(tokenId);
  try {
    const [uriHex, ownerHex] = await Promise.all([
      rpcCall(chainId, '0xc87b56dd' + word(id)),
      rpcCall(chainId, '0x6352211e' + word(id)),
    ]);
    if (!uriHex || !ownerHex) return null;
    const uri = decodeString(uriHex);
    const owner = '0x' + ownerHex.slice(-40);
    let meta = decodeDataUri(uri);
    if (!meta) {
      const url = uri.startsWith('ipfs://') ? `https://ipfs.io/ipfs/${uri.slice(7)}` : sanitizeHttpsUrl(uri);
      if (url) {
        const r = await fetch(url, { signal: AbortSignal.timeout(8_000), headers: { accept: 'application/json' } });
        if (r.ok) meta = JSON.parse((await r.text()).slice(0, MAX_URI_CHARS));
      }
    }
    if (!meta) return null;
    return registrationToRow(meta, { chainId, tokenId, owner });
  } catch {
    return null;
  }
}

type BlockscoutPage = { items?: Array<{ id?: string; token?: { address_hash?: string } }>; next_page_params?: Record<string, unknown> | null };

async function explorerJson(url: string): Promise<BlockscoutPage | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(12_000), headers: { 'user-agent': UA['user-agent'] } });
    return res.ok ? ((await res.json()) as BlockscoutPage) : null;
  } catch {
    return null;
  }
}

const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';

async function jsonRpc<T>(url: string, method: string, params: unknown[]): Promise<T | null> {
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: UA,
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return null;
    const j = (await res.json()) as { result?: T; error?: unknown };
    return j.error ? null : (j.result ?? null);
  } catch {
    return null;
  }
}

/** Run async jobs a few at a time so a free public RPC is not flooded. */
async function pool<T>(jobs: Array<() => Promise<T>>, size: number): Promise<T[]> {
  const out: T[] = new Array(jobs.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, jobs.length) }, async () => {
      while (next < jobs.length) {
        const i = next++;
        out[i] = await jobs[i]!();
      }
    }),
  );
  return out;
}

/** Registry tokens minted or transferred to `owner`, found through eth_getLogs over the chain's allowed window. */
export async function logTokenIds(chainId: number, owner: string): Promise<string[]> {
  const cfg = ONCHAIN_CHAINS[chainId];
  if (!cfg) return [];
  const headHex = await jsonRpc<string>(cfg.logs.rpc, 'eth_blockNumber', []);
  if (!headHex) return [];
  const head = Number(BigInt(headHex));
  const start = Number.isFinite(cfg.logs.lookback) ? Math.max(0, head - cfg.logs.lookback) : 0;
  const ownerTopic = '0x' + '0'.repeat(24) + owner.slice(2).toLowerCase();
  const jobs: Array<() => Promise<string[]>> = [];
  for (let from = start; from <= head; from += cfg.logs.maxRange) {
    const to = Math.min(from + cfg.logs.maxRange - 1, head);
    jobs.push(async () => {
      const logs = await jsonRpc<Array<{ topics?: string[] }>>(cfg.logs.rpc, 'eth_getLogs', [
        { address: ERC8004_REGISTRY, fromBlock: '0x' + from.toString(16), toBlock: '0x' + to.toString(16), topics: [TRANSFER_TOPIC, null, ownerTopic] },
      ]);
      return (logs ?? []).map((l) => (l.topics?.[3] ? BigInt(l.topics[3]).toString() : '')).filter(Boolean);
    });
  }
  const chunks = await pool(jobs, 4);
  return Array.from(new Set(chunks.flat()));
}

/** Keep only tokens `owner` still holds (a token may have been transferred away since the log). */
export async function stillOwnedBy(chainId: number, owner: string, tokenIds: string[]): Promise<string[]> {
  const want = owner.toLowerCase().slice(2);
  const checks = await pool(
    tokenIds.map((t) => async () => {
      if (!/^\d{1,18}$/.test(t)) return null;
      const r = await rpcCall(chainId, '0x6352211e' + word(BigInt(t))).catch(() => null);
      return r && r.slice(-40).toLowerCase() === want ? t : null;
    }),
    6,
  );
  return checks.filter((t): t is string => t !== null);
}

/** Token ids of registry NFTs held by `owner`: explorer where one is usable, otherwise a log scan. */
export async function ownedTokenIds(chainId: number, owner: string, maxPages = 4): Promise<string[]> {
  if (!ONCHAIN_CHAINS[chainId]?.explorer) return logTokenIds(chainId, owner);
  const base = ONCHAIN_CHAINS[chainId]!.explorer!;
  const out: string[] = [];
  let params = '';
  for (let i = 0; i < maxPages; i++) {
    const page = await explorerJson(`${base}/api/v2/addresses/${owner}/nft?type=ERC-721${params}`);
    if (!page) break;
    for (const it of page.items ?? []) {
      if (it.token?.address_hash?.toLowerCase() === ERC8004_REGISTRY.toLowerCase() && it.id) out.push(String(it.id));
    }
    if (!page.next_page_params) break;
    params = '&' + new URLSearchParams(Object.entries(page.next_page_params).map(([k, v]) => [k, String(v)])).toString();
  }
  return out;
}

/** Newest registry token ids on an explorer chain. */
export async function recentTokenIds(chainId: number, limit: number): Promise<string[]> {
  const base = ONCHAIN_CHAINS[chainId]?.explorer;
  if (!base) return [];
  const page = await explorerJson(`${base}/api/v2/tokens/${ERC8004_REGISTRY}/instances`);
  return (page?.items ?? []).map((i) => String(i.id)).filter(Boolean).slice(0, limit);
}

// ---------------------------------------------------------------------------------------------
// Newest registrations per chain (marketplace fallback when 8004scan is down)
// ---------------------------------------------------------------------------------------------

const MINT_FROM = '0x' + '0'.repeat(64);

/** Newest registry token ids on a chain, newest first. Mints are found as Transfer events from the zero address. */
export async function recentMintTokenIds(chainId: number, limit: number): Promise<string[]> {
  const cfg = ONCHAIN_CHAINS[chainId];
  if (!cfg) return [];
  if (cfg.explorer) return recentTokenIds(chainId, limit);
  const headHex = await jsonRpc<string>(cfg.logs.rpc, 'eth_blockNumber', []);
  if (!headHex) return [];
  const head = Number(BigInt(headHex));
  const floor = Number.isFinite(cfg.logs.lookback) ? Math.max(0, head - cfg.logs.lookback) : 0;
  const found = new Set<string>();
  // Newest windows first, a few at a time, stopping once there are enough ids.
  let to = head;
  while (to >= floor && found.size < limit) {
    const batch: Array<[number, number]> = [];
    for (let i = 0; i < 4 && to >= floor; i++) {
      const from = Math.max(floor, to - cfg.logs.maxRange + 1);
      batch.push([from, to]);
      to = from - 1;
    }
    const results = await Promise.all(
      batch.map(([from, end]) =>
        jsonRpc<Array<{ topics?: string[] }>>(cfg.logs.rpc, 'eth_getLogs', [
          { address: ERC8004_REGISTRY, fromBlock: '0x' + from.toString(16), toBlock: '0x' + end.toString(16), topics: [TRANSFER_TOPIC, MINT_FROM] },
        ]),
      ),
    );
    for (const logs of results) for (const l of logs ?? []) if (l.topics?.[3]) found.add(BigInt(l.topics[3]).toString());
  }
  return Array.from(found).sort((a, b) => (BigInt(b) > BigInt(a) ? 1 : -1)).slice(0, limit);
}

const RECENT_TTL_MS = 10 * 60_000;
const ROW_TTL_MS = 60 * 60_000;
const recentCache = new Map<string, { at: number; rows: OnchainAgentRow[] }>();
const rowCache = new Map<string, { at: number; row: OnchainAgentRow | null }>();

async function cachedHydrate(chainId: number, tokenId: string): Promise<OnchainAgentRow | null> {
  const key = `${chainId}:${tokenId}`;
  const hit = rowCache.get(key);
  if (hit && Date.now() - hit.at < ROW_TTL_MS) return hit.row;
  const row = await hydrateOnchainAgent(chainId, tokenId);
  if (rowCache.size > 600) rowCache.clear();
  rowCache.set(key, { at: Date.now(), row });
  return row;
}

/**
 * Newest agents on each chain, read from the registry. Cached for 10 minutes per chain, and a stale copy is served
 * if a refresh fails, so a flaky public RPC does not empty the marketplace.
 */
export async function recentAgentRows(chainIds: number[], perChain = 12): Promise<OnchainAgentRow[]> {
  const lists = await Promise.all(
    chainIds
      .filter(chainSupported)
      .map(async (chainId) => {
        const key = `${chainId}:${perChain}`;
        const hit = recentCache.get(key);
        if (hit && Date.now() - hit.at < RECENT_TTL_MS) return hit.rows;
        try {
          const ids = await recentMintTokenIds(chainId, perChain);
          const rows = (await pool(ids.map((t) => () => cachedHydrate(chainId, t)), 6)).filter(
            (r): r is OnchainAgentRow => r !== null,
          );
          if (rows.length) {
            recentCache.set(key, { at: Date.now(), rows });
            return rows;
          }
        } catch {
          /* fall through to the stale copy */
        }
        return hit?.rows ?? [];
      }),
  );
  return lists.flat();
}

// ---------------------------------------------------------------------------------------------
// Detailed reads for the indexer (tell a missing token apart from a failing RPC)
// ---------------------------------------------------------------------------------------------

export type RpcOutcome = { kind: 'ok'; result: string } | { kind: 'revert' } | { kind: 'fail' };

let rpcTurn = 0;

async function callOneRpc(url: string, data: string): Promise<RpcOutcome> {
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: UA,
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to: ERC8004_REGISTRY, data }, 'latest'] }),
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) return { kind: 'fail' };
    const j = (await res.json()) as { result?: string; error?: { code?: number; message?: string } };
    if (j.error) {
      const msg = String(j.error.message ?? '').toLowerCase();
      return j.error.code === 3 || msg.includes('revert') || msg.includes('nonexistent') ? { kind: 'revert' } : { kind: 'fail' };
    }
    return typeof j.result === 'string' && j.result !== '0x' ? { kind: 'ok', result: j.result } : { kind: 'revert' };
  } catch {
    return { kind: 'fail' };
  }
}

/** eth_call against the registry. Rotates through the chain's public nodes and moves on when one errors or throttles. */
export async function rpcCallDetailed(chainId: number, data: string): Promise<RpcOutcome> {
  const cfg = ONCHAIN_CHAINS[chainId]!;
  const urls = [cfg.rpc, ...(cfg.alt ?? [])];
  const start = rpcTurn++ % urls.length;
  for (let i = 0; i < urls.length; i++) {
    const r = await callOneRpc(urls[(start + i) % urls.length]!, data);
    if (r.kind !== 'fail') return r;
  }
  return { kind: 'fail' };
}

/** True/false when the chain answers; throws when it cannot be reached. */
export async function tokenExists(chainId: number, id: number): Promise<boolean> {
  const r = await rpcCallDetailed(chainId, '0x6352211e' + word(BigInt(id)));
  if (r.kind === 'fail') throw new Error('rpc_unavailable');
  return r.kind === 'ok';
}

/** Highest existing token id (ids are sequential). Starts from `hint` when the previous max is known. */
export async function findMaxId(chainId: number, hint: number, exists: (id: number) => Promise<boolean> = (i) => tokenExists(chainId, i)): Promise<number> {
  if (hint > 0) {
    let max = hint;
    let misses = 0;
    // Walk forward past the hint; tolerate a few burned ids.
    for (let id = hint + 1; id <= hint + 400 && misses < 3; id++) {
      if (await exists(id)) {
        max = id;
        misses = 0;
      } else misses++;
    }
    return max;
  }
  let lo = 0;
  let hi = 1;
  while (hi < 2 ** 26 && (await exists(hi))) {
    lo = hi;
    hi *= 2;
  }
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (await exists(mid)) lo = mid;
    else hi = mid;
  }
  return lo;
}

export type HydrateResult =
  | { status: 'ok'; row: OnchainAgentRow }
  /** The token exists but its record cannot be read (dead link, bad JSON). Owner is still known. */
  | { status: 'unreadable'; owner: string }
  | { status: 'missing' | 'error' };

/** Like hydrateOnchainAgent, but says why nothing came back so the indexer can retry only real failures. */
export async function hydrateDetailed(chainId: number, tokenId: number): Promise<HydrateResult> {
  const id = BigInt(tokenId);
  const [uriRes, ownerRes] = await Promise.all([
    rpcCallDetailed(chainId, '0xc87b56dd' + word(id)),
    rpcCallDetailed(chainId, '0x6352211e' + word(id)),
  ]);
  if (uriRes.kind === 'fail' || ownerRes.kind === 'fail') return { status: 'error' };
  if (uriRes.kind === 'revert' || ownerRes.kind === 'revert') return { status: 'missing' };
  try {
    const owner = '0x' + ownerRes.result.slice(-40);
    const uri = decodeString(uriRes.result);
    let meta = decodeDataUri(uri);
    if (!meta) {
      const url = uri.startsWith('ipfs://') ? `https://ipfs.io/ipfs/${uri.slice(7)}` : sanitizeHttpsUrl(uri);
      if (!url) return { status: 'unreadable', owner };
      try {
        const r = await fetch(url, { signal: AbortSignal.timeout(4_000), headers: { accept: 'application/json' } });
        if (!r.ok) return { status: 'unreadable', owner };
        meta = JSON.parse((await r.text()).slice(0, MAX_URI_CHARS));
      } catch {
        return { status: 'unreadable', owner };
      }
    }
    if (!meta || typeof meta !== 'object') return { status: 'unreadable', owner };
    return { status: 'ok', row: registrationToRow(meta, { chainId, tokenId: String(tokenId), owner }) };
  } catch {
    return { status: 'unreadable', owner: '0x' + ownerRes.result.slice(-40) };
  }
}
