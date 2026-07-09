/**
 * Normalize a title/artist pair for dedupe comparison:
 * lowercase, strip diacritics, drop bracketed suffixes like "(Remastered 2011)"
 * or "[Live]", collapse punctuation and whitespace.
 */
export function normalizeTrackKey(title: string, artist: string): string {
  return `${normalizePart(title)}::${normalizePart(artist)}`;
}

function normalizePart(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s*[([][^)\]]*[)\]]\s*/g, " ") // drop (...) and [...] qualifiers
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
