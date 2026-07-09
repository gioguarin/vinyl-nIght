/**
 * Track → Spotify URI matching with the PLAN.md §4 fallback chain:
 * direct spotifyId → ISRC search → title/artist search → unmatched.
 * The search function is injected so the chain is unit-testable.
 */

export interface ExportableTrack {
  id: string;
  title: string;
  artist: string;
  spotifyId: string | null;
  isrc: string | null;
}

export type SearchFn = (query: string) => Promise<string | null>; // returns a track id or null

export interface MatchResult {
  trackId: string;
  uri: string;
  via: "spotifyId" | "isrc" | "search";
}

export async function matchTrackToSpotify(
  track: ExportableTrack,
  search: SearchFn,
): Promise<MatchResult | null> {
  if (track.spotifyId) {
    return { trackId: track.id, uri: toUri(track.spotifyId), via: "spotifyId" };
  }
  if (track.isrc) {
    const id = await search(`isrc:${track.isrc}`);
    if (id) return { trackId: track.id, uri: toUri(id), via: "isrc" };
  }
  const id = await search(`track:${sanitize(track.title)} artist:${sanitize(track.artist)}`);
  if (id) return { trackId: track.id, uri: toUri(id), via: "search" };
  return null;
}

function toUri(id: string): string {
  return `spotify:track:${id}`;
}

/** Strip characters that break Spotify's field-filter query syntax. */
function sanitize(s: string): string {
  return s.replace(/["':]/g, " ").replace(/\s+/g, " ").trim();
}
