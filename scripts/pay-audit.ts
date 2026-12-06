/**
 * Buyer for the x402 audit endpoint: pays the price the endpoint asks (default $19, USDC or USD₮) on Celo and prints the audit result and payment tx.
 * Spending rule: the buyer refuses any single payment above --max-usdc (default 25), enforced by the x402 client before anything is signed.
 *
 *   npx tsx scripts/pay-audit.ts                    # dry run: shows the 402 price, pays nothing
 *   PAYER_PRIVATE_KEY=0x... npx tsx scripts/pay-audit.ts --pay [--max-usdc 25]
 *
 * The payer wallet needs enough USDC on Celo mainnet for the price the dry run shows (no CELO needed: the facilitator submits the transfer).
 * The key is read from the environment only and is never printed or written to disk.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { decodePaymentResponseHeader, wrapFetchWithPaymentFromConfig } from '@x402/fetch';
import { decodePaymentRequiredHeader } from '@x402/core/http';
import { ExactEvmScheme } from '@x402/evm';
import { privateKeyToAccount } from 'viem/accounts';

const URL_DEFAULT = 'https://smartsentinels.net/api/audit-x402';
const args = process.argv.slice(2);
const flag = (n: string) => args.includes(`--${n}`);
const opt = (n: string, d: string) => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 && args[i + 1] ? args[i + 1]! : d;
};

const url = opt('url', URL_DEFAULT);
const maxUsdc = Number(opt('max-usdc', '25'));
if (!Number.isFinite(maxUsdc) || maxUsdc <= 0) throw new Error('--max-usdc must be a positive number');
const file = opt('file', 'examples/SimpleVault.sol');
const body = JSON.stringify({ solidityCode: readFileSync(file, 'utf8'), contractName: 'SimpleVault', chainId: 42220 });
const init = { method: 'POST', headers: { 'content-type': 'application/json' }, body } as const;

async function main() {
  if (!flag('pay')) {
    const res = await fetch(url, init);
    console.log('HTTP', res.status);
    const header = res.headers.get('payment-required');
    if (header) console.log(JSON.stringify(decodePaymentRequiredHeader(header), null, 2));
    console.log('\nDry run only. Nothing was paid. Add --pay (and PAYER_PRIVATE_KEY) to buy the audit at the price shown above.');
    return;
  }
  const raw = process.env.PAYER_PRIVATE_KEY?.trim() ?? '';
  const key = raw.startsWith('0x') || raw.startsWith('0X') ? raw.slice(2) : raw; // wallets often export it without 0x
  if (!/^[0-9a-fA-F]{64}$/.test(key)) throw new Error('Set PAYER_PRIVATE_KEY to the 64 hex characters of the key (with or without 0x).');
  const account = privateKeyToAccount(`0x${key}` as `0x${string}`);
  console.log('Paying from', account.address);
  const pay = wrapFetchWithPaymentFromConfig(fetch, {
    schemes: [{ network: 'eip155:42220', client: new ExactEvmScheme(account) }],
    // Spending rule: the x402 client refuses any single payment above this cap before signing.
    spendControls: { maxAmountPerPayment: `$${maxUsdc}` },
  });
  console.log(`Spending rule: refusing any single payment above $${maxUsdc}`);
  const res = await pay(url, init);
  console.log('HTTP', res.status);
  const settled = res.headers.get('payment-response');
  if (settled) {
    const r = decodePaymentResponseHeader(settled) as { success?: boolean; transaction?: string; payer?: string };
    console.log('Payment settled:', r.success, 'tx', r.transaction, 'payer', r.payer);
    if (r.transaction) console.log(`https://celoscan.io/tx/${r.transaction}`);
  }
  const text = await res.text();
  writeFileSync('audit-result.json', text);
  console.log('Audit result saved to audit-result.json (', text.length, 'bytes )');
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
