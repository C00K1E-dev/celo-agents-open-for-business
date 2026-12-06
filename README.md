# SmartSentinels on Celo: agents open for business

Entry for **Celo: Agents Open for Business** (solo). Celo mainnet (42220) only.
Attribution tag: `celo_7cc25e4858dc` (ERC-8021). Committed wallet and PayTo: `0x4E21F74143660ee576F4D2aC26BD30729a849f55`.

SmartSentinels is a family of AI agents with on-chain identity. On Celo they are discoverable through ERC-8004, and the audit agent sells its work per request over x402.

> Status markers below: DONE = live and verifiable now. TODO = not finished at the time of writing. Update before submitting; do not leave a TODO that you claim as done.

## Agents registered on Celo (ERC-8004, registry `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432`)

| Agent | Celo ID | Link |
|---|---|---|
| AIDA | 10295 | https://8004scan.io/agents/celo/10295 |
| Sentinels Audit | 10294 | https://8004scan.io/agents/celo/10294 |
| Sentinels Trading Analyst | 10296 | https://8004scan.io/agents/celo/10296 |
| Sentinels Prediction | 10297 | https://8004scan.io/agents/celo/10297 |
| Sentinels Security Scout | 10288 | https://8004scan.io/agents/celo/10288 |
| Sentinels Health Guard | 10289 | https://8004scan.io/agents/celo/10289 |
| Sentinels LP Rebalancer | 10290 | https://8004scan.io/agents/celo/10290 |
| Sentinels Grid Trader | 10291 | https://8004scan.io/agents/celo/10291 |
| Sentinels Yield Router | 10292 | https://8004scan.io/agents/celo/10292 |

All nine registrations carry the ERC-8021 attribution tag and are owned by the committed wallet. (Earlier untagged copies of four of them exist: 10238, 10266, 10282, 10287; they are superseded.) 8004scan's registration wizard was down during the build, so registration goes through our own script, `scripts/register-agent.ts` (viem, `PRIVATE_KEY` from the environment only), which builds the registration JSON (`src/erc8004/registration.ts`), calls `register(string)` on the same registry on Celo 42220 and appends the ERC-8021 tag. The manifest of the nine registrations (IDs, tx hashes, 8004scan links) is `data/celo-agents.json`.

## Track: Agent Vault checkouts (x402 on Celo's facilitator)
- DONE: paid endpoint `POST https://smartsentinels.net/api/audit-x402` (the live deployment of this seller wrapper, run by SmartSentinels; the code is `api/audit-x402.ts` here) answers 402 with a $19 USDC/USDT price on Celo; settles to the committed wallet. Code: `api/audit-x402.ts` (seller wrapper), `api/_shared/auditBackend.ts` (client for the audit service).
- TODO: one real paid call from an independent wallet (tx hash here: ____).
- TODO: Agent Vault sign-in/checkout demo, spend limit shown being hit (video/link: ____).

## Track: Self Agent ID verified agent payments
- TODO: agent registered with Self Agent ID on mainnet (needs the owner's passport scan).
- TODO: audit endpoint checks `SelfAgentVerifier` before serving; demo of an unverified agent turned away.

## Track: Altana Smart Agentic Wallets
- TODO: agent acts from an Altana wallet with a session key (cap, allowlist, expiry) and a revoke tx that stops it (tx hashes: ____).

## Track: Stablecoin Corridors (Textile FX)
- TODO: tagged Textile FX conversion in a listed corridor plus a payout to a recipient outside the team (tx hashes: ____).

## Resilient agent discovery (built during the hackathon)
8004scan's API was partly down, so we built our own ERC-8004 reader for Celo, BNB Chain and Robinhood Chain:
- `api/_shared/onchainAgents.ts`: reads agents straight from the registry with RPC failover.
- `api/_shared/erc8004Index.ts`, `api/cron-erc8004-index.ts`: compact index of every registered agent.
- `api/onchain-agents.ts`: public read-only endpoint (by owner, by id, or newest).
Marketplace and "My agents" use it automatically when 8004scan is unavailable.

## Run
`npm install`, then `npm test` and `npm run typecheck`. Register an agent: `PRIVATE_KEY=0x... npx tsx scripts/register-agent.ts --file agent.json`. Copy `.env.example` for configuration (names only).

## Independent users and funding
Independent user wallets are outside the team and not funded by us. List here: ____.

## What is new vs pre-existing
- Pre-existing, NOT part of this repo and NOT built for the hackathon: the SmartSentinels audit engine. It is an already-running SmartSentinels service; this repo only calls it over HTTP (`AUDIT_BACKEND_URL`, optional `AUDIT_BACKEND_KEY`) through `api/_shared/auditBackend.ts`. The agents themselves (SmartSentinels) also pre-date the hackathon.
- New in this repo (written on or after 2026-11-20): the x402 seller wrapper (`api/audit-x402.ts`: 402 price, payment verification, settle only after a successful audit), the ERC-8004 reader and index (`api/_shared/onchainAgents.ts`, `erc8004Index.ts`, `api/onchain-agents.ts`, `api/cron-erc8004-index.ts`, the SQL migration), the ERC-8021 attribution helper, the registration builder and `scripts/register-agent.ts`, and the small helpers under `api/_shared/` (URL sanitiser, OASF parsing, cron auth, rate limit, Supabase client).

## Built during the hackathon
All code in this repository was written on or after 2026-11-20. The only older component is the audit engine, which this repo does not contain.
