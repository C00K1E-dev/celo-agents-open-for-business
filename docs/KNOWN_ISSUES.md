# Known issues and what is not done

Written 2026-12-06, before the 2026-12-07 09:00 GMT deadline. This file lists what failed, what is missing and what we chose not to claim, so a reviewer does not have to guess.

## Track status

| Track | State | Evidence |
|---|---|---|
| Agent identity (ERC-8004) | Done | Nine agents registered on Celo mainnet with attribution tag `celo_7cc25e4858dc` (see README) |
| x402 seller | Done | Paid call, tx `0x971a3231e529e3453cfe542b3ccf8ca7fce42cde1f5de19a51ea0103ec8864e0` |
| Agent Vault checkouts | Partial | [AGENT_VAULT_DEMO.md](AGENT_VAULT_DEMO.md): a real Shopify checkout stopped by a spend limit (`limit_reached`). No completed purchase, no Agent Vault sign-in, no x402 payment made through Agent Vault |
| Self Agent ID | Not done, blocked | See below |
| Altana Agent Wallets | Not started | See below |
| Stablecoin Corridors (Textile FX) | Not started | See below |

## Self Agent ID: blocked by an error in the Self app

- The passport was verified in the Self app without trouble.
- Linking an agent to that ID fails. After scanning the registration QR from `@selfxyz/agent-sdk` 0.3.1 (`self-agent register`), the app shows "Proof Failed: Unable to prove your identity to Self Agent ID due to a technical issue. Please try again."
- Tried on mainnet, Android, in `linked` mode (session `e951e33d57feca81f4eed15cc17531a6`, about 17:48 UTC on 2026-12-06) and in `wallet-free` mode (about 17:54 UTC; the app hung on "Proof Requested" first, then failed).
- Both sessions stayed at `handoff_opened` in the CLI. No on-chain registration happened, so there is no agent ID and the audit endpoint has no `SelfAgentVerifier` check. We did not add a check we could not test.
- Reported to the Celo team in the hackathon Telegram group with the session IDs. A reply was still pending when this was written.

## Agent Vault: what the demo does and does not show

- Agent Vault's wallet only pays x402 services sold on its Buy marketplace, so the x402 payment above was made separately, from an outside wallet, and not through Agent Vault.
- The card was a real card with a $1 per-transaction cap. The script stops before the security code and never clicks pay, so nothing was charged and no order exists.
- The shop was allbirds.com. Playbook card selectors for that checkout matched several inputs, so the script fills the Shopify card iframes directly (`scripts/agent-vault-demo.mjs`).

## Altana: not started

Altana sends transactions through its own intent relay, from the wallet contract. We cannot append the ERC-8021 attribution tag to calldata we do not build, so these transactions would probably not count. We asked the Celo team whether they do. We did not spend funds on a setup that may not count.

## Stablecoin Corridors: not started

Textile FX price previews work for USD₮ into wARS, cNGN, wBRL and IDRX (checked 2026-12-06). We did not build the tagged conversion or a payout to a recipient outside the team. The committed wallet holds no USD₮.

## Other limits

- The wallet that made the paid x402 call is not a SmartSentinels team wallet and was funded from an outside address. We do not have more independent-user evidence than that one call.
- The audit price is $19 by default. It was set to $0.10 for the proof-of-payment call through the `X402_AUDIT_PRICE_UNITS` override and restored afterwards.
- Earlier registrations of four agents (Celo IDs 10238, 10266, 10282, 10287) were made before the attribution tag was wired into the registration form. They are superseded by the tagged registrations and are not part of the entry.
- The live endpoint is run by SmartSentinels. This repo holds the code written for the hackathon; the rest of the SmartSentinels platform is in a separate private repository and is not part of this submission.
