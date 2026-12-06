# Known issues and what is not done

Written 2026-12-06, before the 2026-12-07 09:00 GMT deadline. This file lists what failed, what is missing and what we chose not to claim, so a reviewer does not have to guess.

## Track status

| Track | State | Evidence |
|---|---|---|
| Agent identity (ERC-8004) | Done | Nine agents registered on Celo mainnet with attribution tag `celo_7cc25e4858dc` (see README) |
| x402 seller | Done | Paid call, tx `0x971a3231e529e3453cfe542b3ccf8ca7fce42cde1f5de19a51ea0103ec8864e0` |
| Agent Vault checkouts | Partial | [AGENT_VAULT_DEMO.md](AGENT_VAULT_DEMO.md): a real Shopify checkout stopped by a spend limit (`limit_reached`). No completed purchase, no Agent Vault sign-in, no x402 payment made through Agent Vault |
| Self Agent ID | Not done, blocked | See below |
| Altana Agent Wallets | Demonstrated on mainnet; tag and owner-wallet questions open | See below |
| Stablecoin Corridors (Textile FX) | Not entered, by choice | See below |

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

## Altana Agent Wallets: demonstrated on Celo mainnet, with caveats

Summary of [ALTANA_CELO.md](ALTANA_CELO.md). Built during the hackathon in `scripts/altana-celo.mjs`; raw results in `docs/ALTANA_EVIDENCE.json` (run 2026-12-06).

- Altana wallet: `0xD10F14CCAD71fAE272743c83A93FB03C2116d345`, owned by a separate throwaway key (not the committed team wallet).
- Session key: pays only `0x4E21F74143660ee576F4D2aC26BD30729a849f55`, cap 0.3 CELO per day, 1 hour expiry.
- In-policy payment of 0.01 CELO: confirmed, tx `0x208ae9570edb492b979791a7d260ce5920b41bb9b92df8143889289053a4c57a`.
- Payment to an address outside the allowlist: refused ("This session key is not allowed to make this call").
- Revoke: confirmed, tx `0xcd084458ceec4fb1879718702425e0eba9ac5f09307f0063877e60a5a44fb1cd`.
- Payment after the revoke: refused ("Key hash ... is unknown").

Caveats:

- The ERC-8021 tag does not appear in the calldata of these transactions, even though the client was created with our code `celo_7cc25e4858dc` (the SDK's `appCode`). They may not count toward the score. We could not confirm either way.
- The owner is a separate wallet because the committed wallet signs only from the owner's browser. We do not know whether the rules accept that.
- Altana charges a KeyStore registration fee: about 11.2 CELO to register the admin key and about 11.2 CELO to register the session key. The wallet was funded with 26 CELO.
- The audit agent itself only receives payments. This demo is a standalone agent wallet, not part of the audit flow.

### Celo sessions in the SmartSentinels marketplace

The SmartSentinels marketplace (smartsentinels.net, Hired Sessions) lets a buyer hire an agent with an Altana passkey wallet and a capped session key. It worked on BNB Chain; on 2026-12-06 we added Celo mainnet (chain 42220) for the agents we registered on Celo. Celo sessions use Celo allowlists (Uniswap V3 SwapRouter02, Uniswap Universal Router, Ubeswap V2 Router, Aave V3 Pool), pay in CELO, and link to Celoscan. The marketplace code lives in the private SmartSentinels monorepo, so it is not in this repo. As of this writing we have not run a real buyer hire on Celo through the marketplace UI; the standalone script above is the on-chain evidence.

## Stablecoin Corridors (Textile FX): not entered, by choice

We are not covering this track. The track is about converting between USD₮ and local stablecoins on Textile FX. For our product that conversion is not needed, so adding it would only put a third party into the flow for the sake of the track:

- An agent that sells over x402 can be paid in the local stablecoin directly. Celo's x402 facilitator settles wARS, wBRL, wMXN, wCOP, wPEN, wCLP and cNGN (Permit2) as well as USDC and USD₮ (checked against https://x402.celo.org/api/config on 2026-12-06). A buyer in Argentina or Nigeria could pay in their own currency with no swap.
- Our live endpoint currently lists only USDC and USD₮. We did not add the local tokens, because we did not use them in this submission.
- Textile FX price previews do work for USD₮ into wARS, cNGN, wBRL and IDRX (checked 2026-12-06, minimum 1 USD₮ per conversion). We built a small page for a tagged conversion, then removed it. No Textile transaction was made from the agent wallet.
- IDRX is not on the x402 facilitator's list, so it cannot be a buyer's payment token through it.

## Other limits

- The wallet that made the paid x402 call is not a SmartSentinels team wallet and was funded from an outside address. We do not have more independent-user evidence than that one call.
- The audit price is $19 by default. It was set to $0.10 for the proof-of-payment call through the `X402_AUDIT_PRICE_UNITS` override and restored afterwards.
- Earlier registrations of four agents (Celo IDs 10238, 10266, 10282, 10287) were made before the attribution tag was wired into the registration form. They are superseded by the tagged registrations and are not part of the entry.
- The live endpoint is run by SmartSentinels. This repo holds the code written for the hackathon; the rest of the SmartSentinels platform is in a separate private repository and is not part of this submission.
