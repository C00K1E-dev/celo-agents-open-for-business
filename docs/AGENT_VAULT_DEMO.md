# Agent Vault demo: a spending limit stopping a real checkout

Run on 2026-12-06 at about 18:35 UTC with `scripts/agent-vault-demo.mjs`.

1. The agent opens allbirds.com in Agent Vault's browser, picks a pair of shoes (about $100) and adds it to the bag.
2. It opens the Shopify checkout and fills identity and address with mock tokens (`av_id_*`, `av_addr_*`). The agent never sees the real values.
3. It fills the card name and expiry, then the card number token.
4. Agent Vault reads the order total, compares it with the per-transaction cap on the agent card (set to $1) and refuses the card fill:

```
code: limit_reached
Card resolution blocked: this purchase exceeds a spending limit on the linked agent card.
```

Outcome reported by `browser.outcome()`: `deniedCount: 1`, filled kinds `identity` and `address`, no card number typed, no confirmation, nothing charged. The script never clicks pay and never fills the security code.

What this shows: an agent drove a real checkout through Agent Vault and a spend limit set by the account owner stopped it. What it does not show: a completed purchase, an Agent Vault sign-in, or an x402 payment made through Agent Vault (Agent Vault's wallet only pays services sold on Buy). The x402 payment evidence for this project is the separate call described in the README.
