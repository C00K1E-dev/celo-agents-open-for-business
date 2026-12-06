/** ERC-8021 attribution suffix (schema 0) for Celo hackathon scoring. Same bytes as @celo/attribution-tags toDataSuffix. */
export const CELO_ATTRIBUTION_CODE = 'celo_7cc25e4858dc';

const CELO_MAINNET = 42220;

export function toAttributionSuffix(code: string): `0x${string}` {
  if (!/^[a-z0-9_]{1,32}$/.test(code)) throw new Error('bad attribution code');
  const hex = Array.from(new TextEncoder().encode(code))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const len = (code.length).toString(16).padStart(2, '0');
  return `0x${hex}${len}00${'80218021802180218021802180218021'}`;
}

/** Append the tag to calldata. Only on Celo mainnet; other chains are returned unchanged. */
export function withCeloAttribution(chainId: number, data: `0x${string}`): `0x${string}` {
  if (chainId !== CELO_MAINNET) return data;
  return `${data}${toAttributionSuffix(CELO_ATTRIBUTION_CODE).slice(2)}` as `0x${string}`;
}
