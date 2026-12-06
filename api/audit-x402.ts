import type { VercelRequest, VercelResponse } from '@vercel/node';
import { HTTPFacilitatorClient } from '@x402/core/server';
import { x402ResourceServer } from '@x402/core/server';
import {
  decodePaymentSignatureHeader,
  encodePaymentRequiredHeader,
  encodePaymentResponseHeader,
} from '@x402/core/http';
import { ExactEvmScheme } from '@x402/evm/exact/server';

import { runSentinelsAiAudit, type SentinelsAiAuditResult } from './_shared/auditBackend.js';

/**
 * Pay-per-request Solidity security audit, paid in USDC on Celo over x402.
 *
 *   POST /api/audit-x402   { "solidityCode": "...", "contractName"?, "chainId"?, "contractAddress"? }
 *
 * Without a payment header the route answers 402 with the price. With one it validates the input first (a bad
 * request is never charged), verifies the payment, runs the audit, and settles only if the audit succeeded.
 * The server only RECEIVES money: payTo is a public address and there is no signing key here.
 *
 * Off until X402_AUDIT_ENABLED=1 and X402_API_KEY (Celo facilitator /settle key) are both set.
 */

export const CELO_MAINNET = 'eip155:42220' as const;
export const CELO_FACILITATOR_URL = 'https://api.x402.celo.org';
/** The committed hackathon wallet (receives payments only). */
export const DEFAULT_PAY_TO = '0x4E21F74143660ee576F4D2aC26BD30729a849f55';
/** $19.00 in 6-decimal token units: the default price. */
export const AUDIT_PRICE_UNITS = '19000000';

/** Price in token units. X402_AUDIT_PRICE_UNITS overrides the default (e.g. 100000 = $0.10 for a test call). */
export function auditPriceUnits(): string {
  const v = (process.env.X402_AUDIT_PRICE_UNITS || '').trim();
  return /^\d+$/.test(v) && BigInt(v) > 0n ? v : AUDIT_PRICE_UNITS;
}
export const MAX_SOURCE_CHARS = 50_000;
const MIN_SOURCE_CHARS = 20;
const MAX_TIMEOUT_SECONDS = 300;

/** Celo mainnet stablecoins accepted, with the EIP-712 domain each token needs. All have 6 decimals. */
export const ACCEPTED_TOKENS = [
  { symbol: 'USDC', asset: '0xcebA9300f2b948710d2653dD7B07f33A8B32118C', name: 'USDC', version: '2' },
  { symbol: 'USDT', asset: '0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e', name: 'Tether USD', version: '1' },
] as const;

type Resource = {
  verifyPayment(payload: unknown, requirements: unknown): Promise<{ isValid: boolean; invalidReason?: string }>;
  settlePayment(payload: unknown, requirements: unknown): Promise<{ success: boolean; errorReason?: string; transaction?: string }>;
  buildRequirements(): Promise<unknown[]>;
  createPaymentRequired(requirements: unknown[], url: string, error?: string): Promise<unknown>;
  findMatching(requirements: unknown[], payload: unknown): unknown | undefined;
};

export type AuditX402Deps = {
  enabled: () => boolean;
  getResource: () => Promise<Resource>;
  audit: typeof runSentinelsAiAudit;
};

function payTo(): string {
  const v = (process.env.X402_PAY_TO || DEFAULT_PAY_TO).trim();
  return /^0x[a-fA-F0-9]{40}$/.test(v) ? v : DEFAULT_PAY_TO;
}

let cached: Promise<Resource> | null = null;

async function realResource(): Promise<Resource> {
  const key = process.env.X402_API_KEY?.trim();
  if (!key) throw new Error('x402_api_key_missing');
  const facilitator = new HTTPFacilitatorClient({
    url: process.env.X402_FACILITATOR_URL?.trim() || CELO_FACILITATOR_URL,
    createAuthHeaders: async () => {
      const h = { 'X-API-Key': key };
      return { verify: h, settle: h, supported: h };
    },
  });
  const server = new x402ResourceServer(facilitator);
  server.register(CELO_MAINNET, new ExactEvmScheme());
  await server.initialize();
  const to = payTo();
  return {
    verifyPayment: (p, r) => server.verifyPayment(p as never, r as never),
    settlePayment: (p, r) => server.settlePayment(p as never, r as never),
    buildRequirements: () =>
      server.buildPaymentRequirementsFromOptions(
        ACCEPTED_TOKENS.map((t) => ({
          scheme: 'exact',
          network: CELO_MAINNET,
          payTo: to,
          maxTimeoutSeconds: MAX_TIMEOUT_SECONDS,
          price: { amount: auditPriceUnits(), asset: t.asset, extra: { name: t.name, version: t.version } },
        })),
        {},
      ),
    createPaymentRequired: (reqs, url, error) =>
      server.createPaymentRequiredResponse(
        reqs as never,
        { url, description: 'AI-assisted Solidity security audit (one contract, up to 50,000 characters)', mimeType: 'application/json' },
        error,
      ),
    findMatching: (reqs, payload) => server.findMatchingRequirements(reqs as never, payload as never),
  };
}

const defaultDeps: AuditX402Deps = {
  enabled: () => process.env.X402_AUDIT_ENABLED === '1' && Boolean(process.env.X402_API_KEY?.trim()),
  getResource: () => (cached ??= realResource().catch((e) => {
    cached = null;
    throw e;
  })),
  audit: runSentinelsAiAudit,
};

function json(res: VercelResponse, status: number, body: unknown, headers: Record<string, string> = {}) {
  res.status(status);
  res.setHeader('Content-Type', 'application/json');
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  res.end(JSON.stringify(body));
}

function header(req: VercelRequest, name: string): string | undefined {
  const v = req.headers?.[name];
  return Array.isArray(v) ? v[0] : v;
}

function parseBody(req: VercelRequest): Record<string, unknown> | null {
  const b = (req as { body?: unknown }).body;
  if (b && typeof b === 'object') return b as Record<string, unknown>;
  if (typeof b === 'string') {
    try {
      const p = JSON.parse(b);
      return p && typeof p === 'object' ? (p as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }
  return null;
}

export function makeHandler(deps: AuditX402Deps = defaultDeps) {
  return async function handler(req: VercelRequest, res: VercelResponse) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, PAYMENT-SIGNATURE, X-PAYMENT');
    res.setHeader('Access-Control-Expose-Headers', 'PAYMENT-REQUIRED, PAYMENT-RESPONSE');
    if (req.method === 'OPTIONS') return json(res, 204, '');
    if (req.method !== 'POST' && req.method !== 'GET') return json(res, 405, { error: 'method_not_allowed' });

    if (!deps.enabled()) {
      return json(res, 503, { error: 'x402_audit_not_live', message: 'Pay-per-request audits on Celo are not live yet.' });
    }

    let resource: Resource;
    let requirements: unknown[];
    try {
      resource = await deps.getResource();
      requirements = await resource.buildRequirements();
    } catch (e) {
      console.error('[audit-x402] setup failed', (e as Error)?.message);
      return json(res, 503, { error: 'x402_unavailable', message: 'Payments are temporarily unavailable.' });
    }

    const host = header(req, 'x-forwarded-host') || header(req, 'host') || 'smartsentinels.net';
    const url = `https://${host}/api/audit-x402`;
    const payHeader = header(req, 'payment-signature') || header(req, 'x-payment');

    const challenge = async (error?: string) => {
      const pr = await resource.createPaymentRequired(requirements, url, error);
      return json(res, 402, {}, { 'PAYMENT-REQUIRED': encodePaymentRequiredHeader(pr as never) });
    };

    if (!payHeader || req.method === 'GET') return challenge();

    // Validate before touching money: a bad request is never charged.
    const body = parseBody(req);
    const code = typeof body?.solidityCode === 'string' ? body.solidityCode.trim() : '';
    if (code.length < MIN_SOURCE_CHARS) return json(res, 400, { error: 'solidityCode_required' });
    if (code.length > MAX_SOURCE_CHARS) {
      return json(res, 400, { error: 'solidityCode_too_large', message: `Standard audits cover up to ${MAX_SOURCE_CHARS} characters.` });
    }

    let payload: unknown;
    try {
      payload = decodePaymentSignatureHeader(payHeader);
    } catch {
      return challenge('invalid_payment_header');
    }
    const matched = resource.findMatching(requirements, payload);
    if (!matched) return challenge('no_matching_requirements');

    let verified: { isValid: boolean; invalidReason?: string };
    try {
      verified = await resource.verifyPayment(payload, matched);
    } catch (e) {
      console.error('[audit-x402] verify failed', (e as Error)?.message);
      return json(res, 502, { error: 'facilitator_unavailable' });
    }
    if (!verified.isValid) return challenge(verified.invalidReason || 'payment_invalid');

    let result: SentinelsAiAuditResult;
    try {
      result = await deps.audit({
        solidityCode: code,
        contractName: typeof body?.contractName === 'string' ? body.contractName : undefined,
        chainId: typeof body?.chainId === 'string' || typeof body?.chainId === 'number' ? body.chainId : undefined,
        contractAddress: typeof body?.contractAddress === 'string' ? body.contractAddress : undefined,
      });
    } catch (e) {
      console.error('[audit-x402] audit threw', (e as Error)?.message);
      return json(res, 500, { error: 'audit_failed', charged: false });
    }
    if (!result.ok) {
      // Nothing is settled when the audit fails, so the buyer keeps their money.
      return json(res, result.status >= 400 ? result.status : 500, { error: result.error, charged: false });
    }

    let settled: { success: boolean; errorReason?: string; transaction?: string };
    try {
      settled = await resource.settlePayment(payload, matched);
    } catch (e) {
      console.error('[audit-x402] settle threw', (e as Error)?.message);
      return json(res, 502, { error: 'settlement_failed', charged: false });
    }
    if (!settled.success) {
      return json(res, 402, { error: 'settlement_failed', reason: settled.errorReason, charged: false });
    }
    return json(res, 200, { ok: true, audit: result.data, payment: { transaction: settled.transaction } }, {
      'PAYMENT-RESPONSE': encodePaymentResponseHeader(settled as never),
    });
  };
}

export default makeHandler();
