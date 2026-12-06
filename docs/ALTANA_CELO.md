# Altana Smart Agentic Wallets on Celo

## Where to see it

- **Product UI:** https://smartsentinels.net/hub/marketplace?tab=sessions . A buyer hires a SmartSentinels agent with an Altana passkey wallet and a capped session key, and can revoke it from the same page. Sessions work on Celo mainnet (chain 42220) for the agents we registered on Celo, as well as on BNB Chain. Celo sessions use Celo allowlists (Uniswap V3 SwapRouter02, Uniswap Universal Router, Ubeswap V2 Router, Aave V3 Pool), pay in CELO and link to Celoscan.
- **Script that produced the on-chain proof:** `scripts/altana-celo.mjs` (`init`, then `run`). Raw output: `ALTANA_EVIDENCE.json`.

## What the track asks for, and what we did (Celo mainnet, 2026-12-06)

| Requirement | Result | Proof |
|---|---|---|
| Agent acts from an Altana wallet | Wallet `0xD10F14CCAD71fAE272743c83A93FB03C2116d345` | [Celoscan](https://celoscan.io/address/0xD10F14CCAD71fAE272743c83A93FB03C2116d345) |
| Session key with cap, allowlist and expiry | Pays only `0x4E21F74143660ee576F4D2aC26BD30729a849f55`, 0.3 CELO per day, expires after 1 hour | `ALTANA_EVIDENCE.json` |
| In-policy payment succeeds | 0.01 CELO sent, confirmed | [`0x208ae957…c57a`](https://celoscan.io/tx/0x208ae9570edb492b979791a7d260ce5920b41bb9b92df8143889289053a4c57a) |
| Payment outside the allowlist is refused | Refused: "This session key is not allowed to make this call" | `ALTANA_EVIDENCE.json` |
| Revoke transaction | Confirmed | [`0xcd084458…1fb`](https://celoscan.io/tx/0xcd084458ceec4fb1879718702425e0eba9ac5f09307f0063877e60a5a44fb1cd) |
| Payment after the revoke is refused | Refused: "Key hash … is unknown" | `ALTANA_EVIDENCE.json` |

## Limits we are stating up front

- The ERC-8021 tag `celo_7cc25e4858dc` was set as the SDK `appCode`, but it does not appear in the calldata of these transactions (Altana sends them through its relay). They may not count toward the score.
- The Altana wallet's owner is a separate throwaway key, not the committed wallet `0x4E21…9f55`, which signs only from the owner's browser.
- The transactions above come from the script. We have not yet run a buyer hire on Celo through the marketplace page.
- Altana charges a registration fee in CELO (about 11 CELO per key). The test wallet was funded with 26 CELO.

## Screenshots (taken 2026-12-06 from the live site and the Celo block explorer)

| | |
|---|---|
| [1-marketplace-celo-agents.png](screenshots/1-marketplace-celo-agents.png) | SmartSentinels marketplace, Discover tab, filtered to Celo: agents registered on Celo (ERC-8004) with their Hire buttons |
| [2-celo-hire-sheet.png](screenshots/2-celo-hire-sheet.png) | Hire sheet for a Celo agent: passkey wallet, 25 CELO on Celo, Altana's one-time registration fee, spend cap in CELO |
| [3-marketplace-sessions-tab.png](screenshots/3-marketplace-sessions-tab.png) | The Sessions tab (it asks for a wallet; hired sessions and their revoke buttons appear there once connected) |
| [4-altana-in-policy-payment.png](screenshots/4-altana-in-policy-payment.png) | Blockscout: the in-policy payment, status Success, method `execute` |
| [5-altana-revoke.png](screenshots/5-altana-revoke.png) | Blockscout: the revoke, status Success, method `execute` |

Screenshots 4 and 5 come from a third-party explorer and include its ads. The "From" address on both is Altana's relayer, not our wallet, because Altana sends the transactions. The Sessions tab screenshot shows the empty, signed-out state: we did not connect a wallet or run a hire on the page.
