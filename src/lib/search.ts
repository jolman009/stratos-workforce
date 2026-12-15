/** Lower-case, trimmed, with curly quotes and extra spaces flattened, so "Dec  14" matches "dec 14". */
export function normalize(text: string) {
  return text.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();
}

/**
 * True when every word of the query appears somewhere in the given texts
 * ("front dec" matches a "Front desk" shift on "Dec 17"). An empty query matches everything.
 */
export function matchesQuery(texts: (string | null | undefined)[], query: string) {
  const words = normalize(query).split(' ').filter(Boolean);
  if (words.length === 0) return true;
  const haystack = normalize(texts.filter(Boolean).join(' '));
  return words.every((w) => haystack.includes(w));
}
