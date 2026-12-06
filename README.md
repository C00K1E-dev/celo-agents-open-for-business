# SmartSentinels on Celo: agents open for business

Solo entry for **Celo: Agents Open for Business**. Celo mainnet (42220) only.

- Attribution tag: `celo_7cc25e4858dc` (ERC-8021)
- Agent wallet and x402 PayTo: `0x4E21F74143660ee576F4D2aC26BD30729a849f55`

SmartSentinels is a family of AI agents with on-chain identity. On Celo each agent is registered on ERC-8004 so other agents and people can discover it, and the audit agent sells its work per request over x402.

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

## Tracks
We built for the Agent Vault, Self Agent ID and Altana tracks. Stablecoin Corridors was not entered. This is what is in place for each and what is not yet:

| Track | In place | Not yet |
|---|---|---|
| Agent Vault | Sign-in to a website through Agent Vault with a stored login (the agent held only tokens), and a spend limit blocking a real checkout ([docs/AGENT_VAULT_DEMO.md](docs/AGENT_VAULT_DEMO.md)); one x402 payment through Celo's facilitator, paid separately and not from the Agent Vault wallet ([tx](https://celoscan.io/tx/0x971a3231e529e3453cfe542b3ccf8ca7fce42cde1f5de19a51ea0103ec8864e0)) | A completed purchase, an x402 payment made from the Agent Vault wallet, the X post |
| Self Agent ID | Attempted and failed: passport verified, but linking the agent fails in the Self app with "Proof Failed" (two sessions, linked and wallet-free mode; details and session IDs in [docs/KNOWN_ISSUES.md](docs/KNOWN_ISSUES.md)). ERC-8004 identities are in place | Self Agent ID registration and the verifier check in the audit endpoint, blocked by the Self app error |
| Altana Agent Wallets | Demonstrated on Celo mainnet with `scripts/altana-celo.mjs`: capped session key, in-policy payment, out-of-policy refusal, revoke, post-revoke refusal. UI: [smartsentinels.net/hub/marketplace?tab=sessions](https://smartsentinels.net/hub/marketplace?tab=sessions). Details, tx hashes and screenshots: [docs/ALTANA_CELO.md](docs/ALTANA_CELO.md) | The ERC-8021 tag does not show in these relayed transactions; the owner is a separate throwaway wallet; no buyer hire has been run on Celo through the marketplace page |
| Stablecoin Corridors | Not entered: local stablecoins can be accepted directly over x402, so a Textile conversion is not needed (see [docs/KNOWN_ISSUES.md](docs/KNOWN_ISSUES.md)) | Textile FX conversion and payout |

What failed and what is not done: [docs/KNOWN_ISSUES.md](docs/KNOWN_ISSUES.md).

We have not claimed evidence for anything in the "Not yet" column.

## Agent Vault: run it yourself

What it is: an agent that does a task on a website without ever holding the secret. In the sign-in demo it logs in with a stored login (it only sees tokens). In the checkout demo it fills a real Shopify checkout and Agent Vault blocks the card fill when the order exceeds the spend limit set on the agent card. What it makes possible: letting an agent operate real accounts and spend real money inside a limit its owner sets, with nothing for the agent to leak.

Setup: `npm install` also installs the Agent Vault SDK, which is listed as an optional dependency because it is served from a tarball URL and not from npm (`https://app.agentvault.io/sdk/agentvault-playwright.tgz`; it is not version-pinned by its publisher). If that download fails, install it by hand with the same URL. Then:

```
cp .env.example .env     # fill SELF_AGENT_PAY_API_KEY from your Agent Vault dashboard
```

Run:

```
node --env-file=.env scripts/agent-vault-signin.mjs https://social.smartsentinels.net/   # needs a login for that site stored in Agent Vault
node --env-file=.env scripts/agent-vault-demo.mjs                                        # needs an agent card with a low per-transaction cap
```

The track treats a card checkout as optional, since a sign-in meets the website requirement. We still ran a real checkout: the agent added a pair of shoes to the cart on allbirds.com and went through the Shopify checkout, and when it reached the card step it hit the spending cap on its Agent Vault card and was blocked (`limit_reached`). No purchase was completed and nothing was charged.

Saved output of the real runs: [sign-in](docs/evidence/agent-vault-signin-run.log) and [checkout stopped by the limit](docs/evidence/agent-vault-checkout-run.log). In the checkout run the result is `code: limit_reached`, `deniedCount: 1`, nothing charged. The demo script's old closing message about the card fill being "accepted" only prints when the card fill did **not** throw; this run threw, so it was never printed (the message is now worded to say the limit was not hit).

Spending rule in this repo: `scripts/pay-audit.ts` (the x402 buyer) refuses any single payment above `--max-usdc` (default 25), enforced by the x402 client before signing. The $1 card cap in the checkout demo is Agent Vault's own rule, set in its dashboard, not code in this repo.

Not shown: the Agent Vault agent wallet paying an x402 service on Buy under an agent-card limit, and a named customer wired into this flow. The paid audit call above was made separately.

## Real use
AIDA, our AI medical receptionist, is used by medical offices in Oradea and Salonta, Romania (alpha pilots, off-chain). The agent registered on Celo as AIDA is the same product.

## What is new and what is not
- Not part of this repo and not built for the hackathon: the SmartSentinels audit engine, an already-running service. This repo only calls it over HTTP (`AUDIT_BACKEND_URL`, optional `AUDIT_BACKEND_KEY`) through `api/_shared/auditBackend.ts`. The nine agents themselves also pre-date the hackathon; the registrations on Celo are new.
- Written on or after 2026-11-20 and contained here: the x402 seller wrapper, the ERC-8004 reader and index, the SQL migration, the ERC-8021 helper, the registration builder and script, the Agent Vault scripts (`scripts/agent-vault-signin.mjs`, `scripts/agent-vault-demo.mjs`), the Altana script (`scripts/altana-celo.mjs`), and the small helpers under `api/_shared/`.

## Run
`npm install`, then `npm test` and `npm run typecheck`. Register an agent with `PRIVATE_KEY=0x... npx tsx scripts/register-agent.ts --file agent.json`. Buy an audit over x402: `npx tsx scripts/pay-audit.ts` (dry run, shows the price) or `PAYER_PRIVATE_KEY=0x... npx tsx scripts/pay-audit.ts --pay` (pays the current price in USDC on Celo (check the dry run first), refuses anything above `--max-usdc`, default 25, and prints the payment tx). Altana: `node scripts/altana-celo.mjs init`, fund the printed wallet, then `ALTANA_REGISTER=1 node scripts/altana-celo.mjs run`. Agent Vault: see the section above. Copy `.env.example` for configuration (names only, no values).
