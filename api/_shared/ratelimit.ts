const hits = new Map<string, number[]>();

/** In-memory sliding window. Per process only; good enough for a single serverless instance. */
export function checkRateLimit(opts: { key: string; limit: number; windowMs: number }): { allowed: boolean } {
  const now = Date.now();
  const recent = (hits.get(opts.key) ?? []).filter((t) => now - t < opts.windowMs);
  if (recent.length >= opts.limit) {
    hits.set(opts.key, recent);
    return { allowed: false };
  }
  recent.push(now);
  hits.set(opts.key, recent);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < opts.windowMs)) hits.delete(k);
  return { allowed: true };
}
