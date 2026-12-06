-- Our own index of ERC-8004 agents, read from each chain's Identity Registry (same address on every chain).
-- The marketplace uses it when 8004scan is unavailable. Every registered agent is kept; quality only decides order.
-- Compact on purpose: BNB Chain alone has hundreds of thousands of agents and the Labs database has a size cap.

create table if not exists public.erc8004_agents (
  chain_id integer not null,
  token_id bigint not null,
  owner text,
  name text not null,
  description text,
  image_url text,
  category text,
  -- higher is better; low-quality entries (placeholder names, one-word descriptions, numbered bot series) sort last
  rank smallint not null default 0,
  x402 boolean not null default false,
  mcp text,
  a2a text,
  web text,
  skills text[],
  domains text[],
  primary key (chain_id, token_id)
);

create index if not exists erc8004_agents_browse_idx
  on public.erc8004_agents (rank desc, token_id desc);
create index if not exists erc8004_agents_chain_browse_idx
  on public.erc8004_agents (chain_id, rank desc, token_id desc);
create index if not exists erc8004_agents_owner_idx
  on public.erc8004_agents (lower(owner));

create table if not exists public.erc8004_index_state (
  chain_id integer primary key,
  max_id bigint not null default 0,
  -- next token id to read when working backwards from the newest agent; 0 means the backfill is complete
  cursor_id bigint not null default 0,
  retry_ids bigint[] not null default '{}',
  indexed_count bigint not null default 0,
  last_error text,
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

-- Server-side only (service role bypasses RLS); no public policies.
alter table public.erc8004_agents enable row level security;
alter table public.erc8004_index_state enable row level security;
