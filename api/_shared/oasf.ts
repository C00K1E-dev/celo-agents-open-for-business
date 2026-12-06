export type OasfCapabilities = { skills: string[]; domains: string[] };

const strs = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.length > 0) : [];

/** Read OASF skills and domains from an indexed agent row (`row.services.oasf`). */
export function parseOasf(row: unknown): OasfCapabilities {
  const services = (row as { services?: unknown } | null)?.services;
  let obj: unknown = services;
  if (typeof obj === 'string') {
    try { obj = JSON.parse(obj); } catch { obj = null; }
  }
  const oasf = (obj as { oasf?: { skills?: unknown; domains?: unknown } } | null)?.oasf;
  return { skills: strs(oasf?.skills), domains: strs(oasf?.domains) };
}

const CATEGORY_KEYWORDS: ReadonlyArray<readonly [category: string, words: readonly string[]]> = [
  ['defi', ['defi', 'yield', 'liquidity', 'lending', 'swap', 'dex', 'trading', 'trader', 'staking', 'finance']],
  ['security', ['security', 'audit', 'vulnerab', 'malware', 'threat', 'smart contract']],
  ['data', ['analytics', 'data', 'research', 'prediction', 'forecast', 'market']],
  ['social', ['social', 'community', 'chat', 'messaging', 'content', 'creative']],
  ['developer', ['code', 'developer', 'devops', 'software', 'programming']],
  ['commerce', ['payment', 'commerce', 'shopping', 'marketplace', 'x402']],
];

/** Pick a shelf for an agent from its OASF skills/domains, then name and description. Falls back to 'other'. */
export function inferCategoryFromOasf(oasf: OasfCapabilities, name: string, description: string): string {
  const oasfText = [...oasf.skills, ...oasf.domains].join(' ').toLowerCase();
  const freeText = `${name} ${description}`.toLowerCase();
  for (const text of [oasfText, freeText]) {
    if (!text.trim()) continue;
    for (const [category, words] of CATEGORY_KEYWORDS) {
      if (words.some((w) => text.includes(w))) return category;
    }
  }
  return 'other';
}

/** Names like "Agent", "Test Agent", "My Agent #3" that say nothing about the agent. */
export function isGenericScanAgentName(name: string): boolean {
  const n = name.trim().toLowerCase();
  return !n || /^(my |test |new |untitled |sample |demo )?(ai )?agent( #?\d+)?$/.test(n) || /^(test|untitled|unnamed|default)\b/.test(n);
}

/** Descriptions that are empty or boilerplate. */
export function isGenericScanAgentDescription(description: string): boolean {
  const d = description.trim().toLowerCase();
  return d.length < 20 || /^(an? )?(ai )?agent( description)?\.?$/.test(d) || /^(test|lorem ipsum|no description|description)\b/.test(d);
}
