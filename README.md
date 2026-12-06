# SmartSentinels on Celo: agents open for business

Solo entry for **Celo: Agents Open for Business**. Celo mainnet (42220) only.

- Attribution tag: `celo_7cc25e4858dc` (ERC-8021)
- Agent wallet and x402 PayTo: `0x4E21F74143660ee576F4D2aC26BD30729a849f55`

SmartSentinels is a family of AI agents with on-chain identity. On Celo each agent is registered on ERC-8004 so other agents and people can discover it, and the audit agent sells its work per request over x402.

## At a glance

| Item | Status | Proof |
|---|---|---|
| ERC-8004 identity | Done | Nine agents on Celo, every registration tagged (table below) |
| x402 seller | Done | Paid call, tx [`0x971a3231…64e0`](https://celoscan.io/tx/0x971a3231e529e3453cfe542b3ccf8ca7fce42cde1f5de19a51ea0103ec8864e0) |
| Altana track | Done on mainnet, with caveats | In-policy payment [`0x208ae957…c57a`](https://celoscan.io/tx/0x208ae9570edb492b979791a7d260ce5920b41bb9b92df8143889289053a4c57a), revoke [`0xcd084458…fb1cd`](https://celoscan.io/tx/0xcd084458ceec4fb1879718702425e0eba9ac5f09307f0063877e60a5a44fb1cd) |
| Agent Vault track | Sign-in and spend-limit demos done; no X post in this repo | Run logs in `docs/evidence/` |
| Self Agent ID track | Attempted, failed in the Self app | Session IDs in `docs/KNOWN_ISSUES.md` |
| Stablecoin Corridors track | Not entered | Reason below |

Everything that failed or was not done is stated in the sections below. Nothing here claims evidence we do not have.

## Altana Agent Wallets (done on Celo mainnet)

Script: `scripts/altana-celo.mjs`. Product UI: [smartsentinels.net/hub/marketplace?tab=sessions](https://smartsentinels.net/hub/marketplace?tab=sessions) (hire an agent with a passkey wallet and a capped session key, revoke from the same page; Celo agents use Celo allowlists and pay in CELO). Run on 2026-12-06 from Altana wallet `0xD10F14CCAD71fAE272743c83A93FB03C2116d345`:

| Step | Result |
|---|---|
| Session key | Pays only `0x4E21…9f55`, 0.3 CELO per day, expires after 1 hour |
| In-policy payment of 0.01 CELO | Confirmed: [`0x208ae957…c57a`](https://celoscan.io/tx/0x208ae9570edb492b979791a7d260ce5920b41bb9b92df8143889289053a4c57a) |
| Payment to an address outside the allowlist | Refused: "This session key is not allowed to make this call" |
| Revoke | Confirmed: [`0xcd084458…fb1cd`](https://celoscan.io/tx/0xcd084458ceec4fb1879718702425e0eba9ac5f09307f0063877e60a5a44fb1cd) |
| Payment after the revoke | Refused: "Key hash … is unknown" |

Raw output: `docs/ALTANA_EVIDENCE.json`. Screenshots (marketplace on Celo, hire sheet, both transactions): `docs/screenshots/`.

Limits, stated up front:
- The ERC-8021 tag does not show in these relayed transactions even though the client was set up with our code, so they may not count toward the score.
- The Altana owner is a separate throwaway wallet, not `0x4E21…9f55`, which signs only from its owner's browser.
- No buyer hire has been run on Celo through the marketplace page. The transactions above come from the script.
- Altana charges a registration fee in CELO (about 11 CELO per key); the test wallet was funded with 26 CELO.

## Agent Vault (sign-in and spend limit shown; no X post in this repo)

An agent does a task on a website without ever holding the secret.

- **Sign-in** (`scripts/agent-vault-signin.mjs`): the agent signs in to `social.smartsentinels.net` (our own site, not a third party's) with a login stored in Agent Vault. It only sees tokens, never the password. The site's server log shows `POST /api/auth/login` returning 200 for the run. Log: `docs/evidence/agent-vault-signin-run.log`.
- **Spend limit** (`scripts/agent-vault-demo.mjs`): the track treats a card checkout as optional, but we ran one. The agent added a pair of shoes to the cart on allbirds.com and went through the Shopify checkout. At the card step it hit the spending cap on its Agent Vault card and was blocked (`limit_reached`, `deniedCount: 1`). No purchase was completed and nothing was charged. Log: `docs/evidence/agent-vault-checkout-run.log`.
- **x402 payment through Celo's facilitator:** [`0x971a3231…64e0`](https://celoscan.io/tx/0x971a3231e529e3453cfe542b3ccf8ca7fce42cde1f5de19a51ea0103ec8864e0), paid separately and not from the Agent Vault wallet (that wallet only pays services sold on Buy).
- **Spending rule in this repo:** `scripts/pay-audit.ts` (the x402 buyer) refuses any single payment above `--max-usdc` (default 25). The $1 card cap in the checkout demo is Agent Vault's own rule, set in its dashboard.

Not shown: the Agent Vault wallet paying an x402 service on Buy under a card limit, a named customer wired into this flow, and a completed purchase.

Run it yourself: `npm install` also installs the SDK, listed as an optional dependency because it is served from a tarball (`https://app.agentvault.io/sdk/agentvault-playwright.tgz`) and not from npm. Then `cp .env.example .env`, fill `SELF_AGENT_PAY_API_KEY` from your Agent Vault dashboard, and run `node --env-file=.env scripts/agent-vault-signin.mjs https://social.smartsentinels.net/` (needs a login for that site stored in Agent Vault) or `node --env-file=.env scripts/agent-vault-demo.mjs` (needs an agent card with a low per-transaction cap).

## Self Agent ID (attempted, failed)

The passport was verified in the Self app without trouble. Linking an agent to that ID fails: after scanning the registration QR from `@selfxyz/agent-sdk` 0.3.1 (`self-agent register`), the app shows "Proof Failed: Unable to prove your identity to Self Agent ID due to a technical issue." We tried it twice on Celo mainnet, on Android: in `linked` mode (session `e951e33d57feca81f4eed15cc17531a6`, about 17:48 UTC on 2026-12-06) and in `wallet-free` mode (about 17:54 UTC; the app hung on "Proof Requested" first, then failed). Both sessions stayed at `handoff_opened`, so nothing was registered on-chain and the audit endpoint has no `SelfAgentVerifier` check. We did not add a check we could not test. We reported it to the Celo team in the hackathon Telegram group.

## Stablecoin Corridors (not entered)

We chose not to enter. The track is about converting between USD₮ and local stablecoins on Textile FX. For our product that conversion is not needed: an agent that sells over x402 can be paid in the local stablecoin directly, because Celo's x402 facilitator settles wARS, wBRL, wMXN, wCOP, wPEN, wCLP and cNGN as well as USDC and USD₮. Adding Textile would only put a third party into the flow for the sake of the track.

## What works today

### Nine agents registered on ERC-8004 (Celo mainnet), every registration tagged
Registry `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432`. All nine are owned by the agent wallet above and each registration transaction carries the ERC-8021 tag.

| Agent | Celo ID | Registration tx | Profile |
|---|---|---|---|
| Sentinels Security Scout | 10288 | [`0x609cdf60…`](https://celoscan.io/tx/0x609cdf608597b99ca6e7443f1aa1dd0c7413f143ac45034655437265abf5c57a) | [8004scan](https://8004scan.io/agents/celo/10288) |
| Sentinels Health Guard | 10289 | [`0x05c4236e…`](https://celoscan.io/tx/0x05c4236ee0993ce8ac2d75bd61d71ccabf835a12c62e5db163b6c3b85158f0fd) | [8004scan](https://8004scan.io/agents/celo/10289) |
| Sentinels LP Rebalancer | 10290 | [`0x5938ab02…`](https://celoscan.io/tx/0x5938ab024d9409d04ca19aefc44661b047632267023a2881fe700518b69219db) | [8004scan](https://8004scan.io/agents/celo/10290) |
| Sentinels Grid Trader | 10291 | [`0xbf5e8a98…`](https://celoscan.io/tx/0xbf5e8a98cb8fb5034ebfe8c25f03f17a0ec884e7f4c12306bad385e27ac31632) | [8004scan](https://8004scan.io/agents/celo/10291) |
| Sentinels Yield Router | 10292 | [`0xdebf7163…`](https://celoscan.io/tx/0xdebf7163593b823d0e08bb9143799621e7cf1daec2e92f6924b902bf6fe3a1c5) | [8004scan](https://8004scan.io/agents/celo/10292) |
| Sentinels Audit | 10294 | [`0xe4d0d888…`](https://celoscan.io/tx/0xe4d0d88877abd7760a20199517cd01de6978d38923c0f7b4c8beefafeb72bebb) | [8004scan](https://8004scan.io/agents/celo/10294) |
| AIDA | 10295 | [`0x1fb4c7f6…`](https://celoscan.io/tx/0x1fb4c7f666c454461720de8cc1b08deb01a8d5cab746e5326b78f99f1a620b5a) | [8004scan](https://8004scan.io/agents/celo/10295) |
| Sentinels Trading Analyst | 10296 | [`0xf2efa665…`](https://celoscan.io/tx/0xf2efa6656670f6bb287277facee54a85dbd67d9e61821fb78c617e128ea72501) | [8004scan](https://8004scan.io/agents/celo/10296) |
| Sentinels Prediction | 10297 | [`0x47862e31…`](https://celoscan.io/tx/0x47862e31bcb587b1a8d1c18ae4d04396e3a7fe3aa93fbf67f20952ec2e6ce936) | [8004scan](https://8004scan.io/agents/celo/10297) |

Earlier untagged copies of four of these (10238, 10266, 10282, 10287) were marked retired and point to their tagged replacements. The manifest is `data/celo-agents.json`.

8004scan's registration wizard was down during the build, so agents are registered with our own script, `scripts/register-agent.ts` (viem, `PRIVATE_KEY` read from the environment only). It builds the registration JSON in `src/erc8004/registration.ts`, calls `register(string)` on the registry and appends the tag.

### Pay-per-request security audit over x402
`POST https://smartsentinels.net/api/audit-x402` answers `402` with a price of $19 in USDC or USDT on Celo (default; `X402_AUDIT_PRICE_UNITS` overrides it), verifies the payment, runs the audit and settles only if the audit succeeded. A bad request is never charged. Payments go to the agent wallet; the server holds no signing key. The seller wrapper is `api/audit-x402.ts` in this repo and the live endpoint is its deployment, run by SmartSentinels.

**Paid call on Celo mainnet:** [`0x971a3231e529e3453cfe542b3ccf8ca7fce42cde1f5de19a51ea0103ec8864e0`](https://celoscan.io/tx/0x971a3231e529e3453cfe542b3ccf8ca7fce42cde1f5de19a51ea0103ec8864e0) moved 0.10 USDC from `0xC18E4aE830273Af36B7ee0a3f3d7965D664E3EfE` to the audit endpoint's PayTo address `0x4E21F74143660ee576F4D2aC26BD30729a849f55` (EIP-3009 `transferWithAuthorization`, submitted by Celo's facilitator), and the endpoint returned the audit. For this test the price was temporarily set to $0.10 through `X402_AUDIT_PRICE_UNITS`; it is back at $19.

### Agent discovery that keeps working when 8004scan is down
We built our own ERC-8004 reader and index for Celo, BNB Chain and Robinhood Chain:
- `api/_shared/onchainAgents.ts` reads agents straight from the registry with RPC failover.
- `api/_shared/erc8004Index.ts` and `api/cron-erc8004-index.ts` keep a compact index of every registered agent.
- `api/onchain-agents.ts` is a public read-only endpoint (by owner, by id, or newest).

## Real use
AIDA, our AI medical receptionist, is used by medical offices in Oradea and Salonta, Romania (alpha pilots, off-chain). The agent registered on Celo as AIDA is the same product.

## What is new and what is not
- Not part of this repo and not built for the hackathon: the SmartSentinels audit engine, an already-running service. This repo only calls it over HTTP (`AUDIT_BACKEND_URL`, optional `AUDIT_BACKEND_KEY`) through `api/_shared/auditBackend.ts`. The nine agents themselves also pre-date the hackathon; the registrations on Celo are new.
- Written on or after 2026-11-20 and contained here: the x402 seller wrapper, the ERC-8004 reader and index, the SQL migration, the ERC-8021 helper, the registration builder and script, the Agent Vault scripts, the Altana script, and the small helpers under `api/_shared/`.

## Run
`npm install`, then `npm test` and `npm run typecheck`. Register an agent with `PRIVATE_KEY=0x... npx tsx scripts/register-agent.ts --file agent.json`. Buy an audit over x402: `npx tsx scripts/pay-audit.ts` (dry run, shows the price) or `PAYER_PRIVATE_KEY=0x... npx tsx scripts/pay-audit.ts --pay` (pays the current price in USDC on Celo, refuses anything above `--max-usdc`, default 25, and prints the payment tx). Altana: `node scripts/altana-celo.mjs init`, fund the printed wallet, then `ALTANA_REGISTER=1 node scripts/altana-celo.mjs run`. Copy `.env.example` for configuration (names only, no values).

More detail, if you want it: `docs/ALTANA_CELO.md`, `docs/AGENT_VAULT_DEMO.md`, `docs/KNOWN_ISSUES.md`.
