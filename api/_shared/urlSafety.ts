/** Accept only well-formed https URLs without credentials; anything else becomes null. */
export function sanitizeHttpsUrl(value: unknown, maxLength = 2048): string | null {
  if (typeof value !== 'string') return null;
  const raw = value.trim();
  if (!raw || raw.length > maxLength) return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' || u.username || u.password || !u.hostname) return null;
    return u.toString();
  } catch {
    return null;
  }
}
