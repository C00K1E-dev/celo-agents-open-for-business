import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { encodePaymentSignatureHeader, decodePaymentRequiredHeader } from '@x402/core/http';

import { AUDIT_PRICE_UNITS, MAX_SOURCE_CHARS, makeHandler, type AuditX402Deps } from './audit-x402.js';

const SOURCE = 'pragma solidity ^0.8.20; contract A { uint256 x; function set(uint256 v) external { x = v; } }';
const PAYLOAD = { x402Version: 2, accepted: { scheme: 'exact' }, payload: { signature: '0xabc' } };

function build(o: { enabled?: boolean; valid?: boolean; settleOk?: boolean; auditOk?: boolean; matched?: boolean } = {}) {
  const calls = { verify: 0, settle: 0, audit: 0 };
  const deps: AuditX402Deps = {
    enabled: () => o.enabled ?? true,
    getResource: async () => ({
      buildRequirements: async () => [{ scheme: 'exact', amount: AUDIT_PRICE_UNITS }],
      createPaymentRequired: async (reqs: unknown[]) => ({ x402Version: 2, accepts: reqs, error: '' }),
      findMatching: () => ((o.matched ?? true) ? { scheme: 'exact' } : undefined),
      verifyPayment: async () => { calls.verify++; return { isValid: o.valid ?? true, invalidReason: 'bad_sig' }; },
      settlePayment: async () => { calls.settle++; return { success: o.settleOk ?? true, transaction: '0xtx', errorReason: 'nope' }; },
    }),
    audit: (async () => {
      calls.audit++;
      return o.auditOk === false
        ? { ok: false, error: 'AI service not configured', status: 500, attempts: 0 }
        : { ok: true, data: { securityScore: 90 }, attempts: 1 };
    }) as AuditX402Deps['audit'],
  };
  return { calls, handler: makeHandler(deps) };
}

function run(handler: ReturnType<typeof makeHandler>, req: { method: string; body?: unknown; paid?: boolean }) {
  let status = 0;
  let body = '';
  const headers: Record<string, string> = {};
  const res = {
    status(s: number) { status = s; return res; },
    setHeader(k: string, v: string) { headers[k.toLowerCase()] = v; return res; },
    end(b: string) { body = b; return res; },
  };
  const reqHeaders: Record<string, string> = { host: 'smartsentinels.net' };
  if (req.paid) reqHeaders['payment-signature'] = encodePaymentSignatureHeader(PAYLOAD as never);
  return handler({ method: req.method, body: req.body, headers: reqHeaders } as never, res as never).then(() => ({
    status,
    headers,
    body: body ? JSON.parse(body) : null,
  }));
}

describe('POST /api/audit-x402', () => {
  it('is off until enabled', async () => {
    const { handler } = build({ enabled: false });
    assert.equal((await run(handler, { method: 'POST' })).status, 503);
  });

  it('answers 402 with the $19 price when no payment is attached', async () => {
    const { handler, calls } = build();
    const r = await run(handler, { method: 'POST', body: { solidityCode: SOURCE } });
    assert.equal(r.status, 402);
    const pr = decodePaymentRequiredHeader(r.headers['payment-required']!) as { accepts: { amount: string }[] };
    assert.equal(pr.accepts[0]!.amount, '19000000');
    assert.equal(calls.audit + calls.settle, 0);
  });

  it('answers GET with the same 402 so scanners can discover the price', async () => {
    const { handler } = build();
    assert.equal((await run(handler, { method: 'GET' })).status, 402);
  });

  it('rejects bad input before verifying or charging', async () => {
    const { handler, calls } = build();
    const tooBig = await run(handler, { method: 'POST', paid: true, body: { solidityCode: 'a'.repeat(MAX_SOURCE_CHARS + 1) } });
    const empty = await run(handler, { method: 'POST', paid: true, body: {} });
    assert.equal(tooBig.status, 400);
    assert.equal(empty.status, 400);
    assert.deepEqual(calls, { verify: 0, settle: 0, audit: 0 });
  });

  it('returns the audit and settles after a valid payment', async () => {
    const { handler, calls } = build();
    const r = await run(handler, { method: 'POST', paid: true, body: { solidityCode: SOURCE } });
    assert.equal(r.status, 200);
    assert.equal(r.body.audit.securityScore, 90);
    assert.ok(r.headers['payment-response']);
    assert.deepEqual(calls, { verify: 1, settle: 1, audit: 1 });
  });

  it('does not run the audit when the payment does not verify', async () => {
    const { handler, calls } = build({ valid: false });
    const r = await run(handler, { method: 'POST', paid: true, body: { solidityCode: SOURCE } });
    assert.equal(r.status, 402);
    assert.deepEqual(calls, { verify: 1, settle: 0, audit: 0 });
  });

  it('does not settle when the audit fails, so the buyer is not charged', async () => {
    const { handler, calls } = build({ auditOk: false });
    const r = await run(handler, { method: 'POST', paid: true, body: { solidityCode: SOURCE } });
    assert.equal(r.status, 500);
    assert.equal(r.body.charged, false);
    assert.equal(calls.settle, 0);
  });

  it('withholds the audit if settlement fails', async () => {
    const { handler } = build({ settleOk: false });
    const r = await run(handler, { method: 'POST', paid: true, body: { solidityCode: SOURCE } });
    assert.equal(r.status, 402);
    assert.equal(r.body.audit, undefined);
  });
});
