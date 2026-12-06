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

## Sign-in through Agent Vault (2026-12-06, about 21:33 UTC)

Script: `scripts/agent-vault-signin.mjs`. Site: https://social.smartsentinels.net (Sentinels Social Media Manager, our own product).

1. The login (username and password) was saved in the Agent Vault dashboard by the account owner. The agent lists it with `tokensForUrl` and only receives placeholder tokens.
2. The agent opens the sign-in page, fills the email and password fields with the tokens, and clicks Sign in. Agent Vault reports `filledFieldKinds: ["login_username", "login_password"]`, `credentialWrites: []`.
3. The site's own server log shows the sign-in: `POST /api/auth/login` returned 200 at 21:33:18 UTC, followed by the signed-in calls for projects, state and automations.

The agent never saw the password. Agent Vault then blocks page snapshots and screenshots for the rest of the session (the screenshot comes out black), so the post-sign-in check relies on the server log. Agent Vault's own `observe()` still reported the form fields after the click, so we do not use it as proof.

Limits: this is a site we operate, not a third-party site. Earlier attempts in the same session clicked the wrong element and did not submit the form (no login request in the server log); the final script uses `button[type=submit]`.
