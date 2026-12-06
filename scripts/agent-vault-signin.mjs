// Agent Vault sign-in demo (Celo "Agents Open for Business"): sign in to a website with a login stored in Agent Vault.
// The agent only ever holds placeholder tokens (login.tokens.username / login.tokens.password); the proxy swaps in the real values.
// Needs: npm install https://app.agentvault.io/sdk/agentvault-playwright.tgz and the SELF_AGENT_PAY_* env vars, plus a login for the site in Agent Vault.
// Run: node --env-file=.env scripts/agent-vault-signin.mjs https://social.smartsentinels.net/
import { chromium, tokensForUrl } from "@agentvault/playwright";
const url = process.argv[2] || "https://social.smartsentinels.net/";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t = await tokensForUrl(url);
const login = t.logins[0];
if (!login) throw new Error("No Agent Vault login is stored for " + url);
const result = { site: new URL(url).host, loginLabel: login.label, tokenKinds: Object.keys(login.tokens), steps: [] };
const browser = await chromium.launch();
const page = await browser.newPage();
try {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 }); await sleep(3000);
  await page.fill("input[type=email], input[name=email], input[autocomplete=username]", login.tokens.username); result.steps.push("username token filled");
  await page.fill("input[type=password]", login.tokens.password); result.steps.push("password token filled");
  await page.click("button[type=submit]"); result.steps.push("clicked Sign in");
  await sleep(6000);
  result.observe = await page.observe();
} catch (e) { result.error = { code: e.code, message: String(e.message || e).slice(0, 400) }; }
try { result.outcome = await browser.outcome(); } catch {}
console.log("RESULT " + JSON.stringify(result, null, 1));
await browser.close();
