// Altana Smart Agentic Wallet on Celo mainnet: capped session key, allowlist, expiry, revoke.
//   node scripts/altana-celo.mjs init   -> makes a throwaway owner key (.altana/owner.key), prints the wallet address to fund
//   node scripts/altana-celo.mjs run    -> grant session, in-policy spend, out-of-policy attempt, revoke, post-revoke attempt
// Written during the hackathon. The owner key is a separate throwaway key, never the committed team wallet.
import { createClient, CELO, createPrivateKeySigner, signerFromPrivateKey } from '@altananetwork/sdk';
import { generatePrivateKey } from 'viem/accounts';
import { parseEther, formatEther, createPublicClient, http } from 'viem';
import { celo } from 'viem/chains';
import fs from 'node:fs';

const DIR = '.altana';
const KEY = `${DIR}/owner.key`;
const OUT = 'docs/ALTANA_EVIDENCE.json';
const APP_CODE = 'celo_7cc25e4858dc'; // ERC-8021 code issued at Loops enrollment
const ALLOWED = '0x4E21F74143660ee576F4D2aC26BD30729a849f55'; // the only address the session may pay
const BLOCKED = '0x000000000000000000000000000000000000dEaD'; // not on the allowlist
const SPEND = parseEther('0.3'); // daily cap, covers relay fees paid from the session's own caps

const client = createClient({ chains: [CELO], appCode: APP_CODE });
const mode = process.argv[2];

if (mode === 'init') {
  fs.mkdirSync(DIR, { recursive: true });
  if (!fs.existsSync(KEY)) fs.writeFileSync(KEY, generatePrivateKey(), { mode: 0o600 });
  const signer = signerFromPrivateKey(fs.readFileSync(KEY, 'utf8').trim());
  const wallet = await client.createWallet({ signer });
  console.log('Altana wallet (fund with ~1 CELO on Celo):', wallet.address);
  process.exit(0);
}

if (mode !== 'run') { console.log('usage: init | run'); process.exit(1); }

const signer = signerFromPrivateKey(fs.readFileSync(KEY, 'utf8').trim());
const wallet = await client.createWallet({ signer });
const pub = createPublicClient({ chain: celo, transport: http() });
const bal = await pub.getBalance({ address: wallet.address });
console.log('wallet', wallet.address, 'balance', formatEther(bal), 'CELO');
if (bal < parseEther('0.5')) { console.error('Fund the wallet with at least 0.5 CELO first.'); process.exit(1); }

const evidence = { chainId: 42220, wallet: wallet.address, appCode: APP_CODE, allowed: ALLOWED, spendCapCELO: '0.3/day', steps: [] };
const log = (name, r) => { evidence.steps.push({ name, ...r }); console.log(name, JSON.stringify(r)); };
const tryExec = async (name, session, to) => {
  try {
    const r = await client.execute({ session, calls: [{ to, value: parseEther('0.01'), data: '0x' }] });
    log(name, { ok: true, result: JSON.parse(JSON.stringify(r, (_, v) => (typeof v === 'bigint' ? v.toString() : v))) });
  } catch (e) { log(name, { ok: false, error: String(e?.message || e).slice(0, 300) }); }
};

const session = await client.grantSession({
  wallet, signer, sessionSigner: createPrivateKeySigner(),
  permissions: { calls: [{ to: ALLOWED }], spend: [{ limit: SPEND, period: 'day' }] },
  expiry: Math.floor(Date.now() / 1000) + 3600,
  register: process.env.ALTANA_REGISTER === '1',
});
log('grantSession', { ok: true, publicKey: session.publicKey, expiry: session.expiry });
await tryExec('in-policy payment (expected ok)', session, ALLOWED);
await tryExec('out-of-policy payment (expected refused)', session, BLOCKED);
const rv = await client.revokeSession({ wallet, signer, session });
log('revokeSession', { ok: true, result: JSON.parse(JSON.stringify(rv, (_, v) => (typeof v === 'bigint' ? v.toString() : v))) });
await tryExec('after revoke (expected refused)', session, ALLOWED);

fs.writeFileSync(OUT, JSON.stringify(evidence, null, 2));
console.log('saved', OUT);
