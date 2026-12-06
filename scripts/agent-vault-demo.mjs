// Agent Vault demo (Celo "Agents Open for Business"): open a real Shopify store, fill the checkout with Agent Vault mock tokens, never place the order.
// Needs: npm install https://app.agentvault.io/sdk/agentvault-playwright.tgz  and  SELF_AGENT_PAY_API_KEY / SELF_AGENT_PAY_PROXY_URL / SELF_AGENT_PAY_API_URL in the environment.
// Run: node --env-file=.env scripts/agent-vault-demo.mjs
import { chromium, listTokens } from "@agentvault/playwright";
import * as pb from "@agentvault/playwright/playbooks";
const log = (m) => console.log(`[demo] ${m}`);
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const tokens = await listTokens();
process.env.AGENT_USER_ID = tokens.userId;
const cat = pb.catalogFromTokens(tokens, { label: tokens.addresses?.[0]?.label ?? "bill" });
const browser = await chromium.launch(); const page = await browser.newPage();
const result = { site: "allbirds.com", steps: [] };
async function tryClick(label, sels) {
  for (const s of sels) { try { await page.click(s, { timeout: 8000 }); log(`${label}: ${s}`); result.steps.push(label); return true; } catch {} }
  log(`${label}: FAILED`); return false;
}
try {
  await page.goto("https://www.allbirds.com/collections/mens-shoes", { waitUntil: "domcontentloaded", timeout: 60000 });
  await sleep(3000); await pb.dismissConsent(page).catch(() => {});
  if (!await tryClick("open product", ['a:has-text("Men\'s Tree Runner NZ")'])) throw new Error("product not opened");
  await sleep(5000);
  if (!await tryClick("select size", ['button:has-text("Select size 10")', 'button[aria-label="Select size 10"]'])) throw new Error("size not selected");
  await sleep(1500);
  if (!await tryClick("add to bag", ['button:has-text("Add to Bag")', 'button:has-text("Add to Cart")', 'button:has-text("Add To Bag")', 'button:has-text("Add To Cart")'])) throw new Error("add failed");
  await sleep(4000);
  const cart = String(await page.snapshot({ depth: 40 })).split("\n").filter(l => /Cart \(|Checkout|Subtotal|\$[0-9]/i.test(l)).slice(0, 8);
  log("cart: " + cart.join(" | ").slice(0, 400));
  if (!await tryClick("checkout", ['button:has-text("Checkout")', 'a:has-text("Checkout")', 'button:has-text("Check out")', 'a:has-text("Check out")'])) throw new Error("checkout not reachable");
  await sleep(7000);
  const platform = await pb.detectPlatform(page); result.platform = platform; log(`platform: ${platform}`);
  try { const fill = await pb.fillCheckout(page, platform, cat, { log, place: false }); result.fill = fill; log(`fillCheckout -> ${JSON.stringify(fill)}`); }
  catch (e) { log(`playbook card step failed (${String(e.message||e).slice(0,80)}); filling Shopify card iframes directly`); }
  const fr = (n) => page.frameLocator(`iframe[name*="card-fields-${n}"]`);
  await sleep(2000);
  await fr("name").locator('input[name="name"]').pressSequentially(cat.fullName || `av_id_full_name_${tokens.userId}`); log("card name filled");
  await fr("expiry").locator('input[name="expiry"]').pressSequentially(cat.exp); log("expiry filled");
  log("filling card number token (the vault checks the order total against the agent card limits here)");
  await fr("number").locator('input[name="number"]').pressSequentially(cat.cardNumber);
  log("Card number fill returned without error, so the limit was NOT hit on this run (no CVV, no order placed)"); result.cardNumberFilled = true;
} catch (e) {
  result.error = { code: e.code, message: String(e.message || e).slice(0, 500) };
  log(`STOPPED: code=${e.code} ${String(e.message || e).slice(0, 400)}`);
}
try { result.outcome = await browser.outcome(); } catch (e) { result.outcomeError = String(e.message || e).slice(0, 200); }
console.log("[demo] RESULT " + JSON.stringify(result, null, 1));
await browser.close();
