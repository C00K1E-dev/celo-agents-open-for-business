export type AuditInput = {
  solidityCode: string;
  contractName?: string;
  chainId?: string | number;
  contractAddress?: string;
};

/** Minimal result shape the x402 seller needs. `data` is whatever report the backend returns. */
export type SentinelsAiAuditResult =
  | { ok: true; data: Record<string, unknown>; attempts: number }
  | { ok: false; error: string; status: number; attempts: number };

export interface AuditBackend {
  audit(input: AuditInput): Promise<SentinelsAiAuditResult>;
}

const TIMEOUT_MS = 120_000;

/**
 * Backend that forwards the source to the existing SmartSentinels audit service (not part of this repo).
 * AUDIT_BACKEND_URL is required; AUDIT_BACKEND_KEY is sent as a Bearer token when set.
 */
export function createHttpAuditBackend(env: NodeJS.ProcessEnv = process.env, fetchImpl: typeof fetch = fetch): AuditBackend {
  return {
    async audit(input) {
      const url = env.AUDIT_BACKEND_URL?.trim();
      if (!url) return { ok: false, error: 'Audit backend not configured', status: 500, attempts: 0 };
      const headers: Record<string, string> = { 'content-type': 'application/json' };
      const key = env.AUDIT_BACKEND_KEY?.trim();
      if (key) headers.authorization = `Bearer ${key}`;
      try {
        const r = await fetchImpl(url, {
          method: 'POST',
          headers,
          body: JSON.stringify(input),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        const body = (await r.json().catch(() => null)) as Record<string, unknown> | null;
        if (!r.ok || !body || typeof body !== 'object') {
          const msg = typeof body?.error === 'string' ? body.error : `Audit backend returned ${r.status}`;
          return { ok: false, error: msg, status: r.ok ? 502 : r.status, attempts: 1 };
        }
        if (body.ok === false) {
          return { ok: false, error: typeof body.error === 'string' ? body.error : 'Audit failed', status: 502, attempts: 1 };
        }
        const data = body.data && typeof body.data === 'object' ? (body.data as Record<string, unknown>) : body;
        return { ok: true, data, attempts: 1 };
      } catch (e) {
        return { ok: false, error: `Audit backend unreachable: ${(e as Error)?.message ?? 'error'}`, status: 502, attempts: 1 };
      }
    },
  };
}

/** Entry point used by the x402 seller; calls the audit service over HTTP. */
export function runSentinelsAiAudit(input: AuditInput): Promise<SentinelsAiAuditResult> {
  return createHttpAuditBackend().audit(input);
}
