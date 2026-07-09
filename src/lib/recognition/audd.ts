import type { Match, RecognitionProvider } from "@/lib/recognition/types";

const AUDD_URL = "https://api.audd.io/";

interface AuddSpotify {
  id?: string;
  external_ids?: { isrc?: string };
  album?: { images?: { url?: string }[] };
}

interface AuddAppleMusic {
  isrc?: string;
  artwork?: { url?: string; width?: number; height?: number };
}

export interface AuddResult {
  artist?: string;
  title?: string;
  album?: string;
  song_link?: string;
  spotify?: AuddSpotify | null;
  apple_music?: AuddAppleMusic | null;
  score?: number;
}

export interface AuddResponse {
  status?: string;
  result?: AuddResult | null;
  error?: { error_code?: number; error_message?: string };
}

/**
 * Map an AudD API response body to a Match (or null for no match).
 * Exported separately from the transport so it can be unit-tested.
 */
export function parseAuddResponse(body: unknown): Match | null {
  if (typeof body !== "object" || body === null) {
    throw new Error("AudD returned a non-object response");
  }
  const res = body as AuddResponse;
  if (res.status === "error") {
    throw new Error(
      `AudD error ${res.error?.error_code ?? "?"}: ${res.error?.error_message ?? "unknown"}`,
    );
  }
  const r = res.result;
  if (!r || typeof r !== "object") return null; // no match — a normal outcome
  if (typeof r.title !== "string" || typeof r.artist !== "string" || !r.title || !r.artist) {
    return null;
  }

  const spotify = r.spotify ?? undefined;
  const apple = r.apple_music ?? undefined;
  const isrc = spotify?.external_ids?.isrc ?? apple?.isrc;

  return {
    title: r.title,
    artist: r.artist,
    album: r.album || undefined,
    artworkUrl: spotify?.album?.images?.[0]?.url ?? appleArtworkUrl(apple),
    isrc: isrc || undefined,
    spotifyId: spotify?.id || undefined,
    // AudD's primary endpoint doesn't score matches; leave confidence unset
    // unless a score is present (e.g. from the humming endpoint).
    confidence: typeof r.score === "number" ? r.score / 100 : undefined,
    provider: "audd",
    raw: body,
  };
}

/** Apple artwork URLs are templates like ".../{w}x{h}bb.jpg". */
function appleArtworkUrl(apple?: AuddAppleMusic): string | undefined {
  const url = apple?.artwork?.url;
  if (!url) return undefined;
  return url.replace("{w}", "600").replace("{h}", "600");
}

export class AuddProvider implements RecognitionProvider {
  readonly name = "audd";

  constructor(private readonly apiToken: string) {
    if (!apiToken) throw new Error("AUDD_API_TOKEN is not set");
  }

  async recognize(audio: Buffer, mimeType: string): Promise<Match | null> {
    const form = new FormData();
    form.append("api_token", this.apiToken);
    form.append("return", "spotify,apple_music");
    form.append("file", new Blob([new Uint8Array(audio)], { type: mimeType }), "sample.webm");

    const res = await fetch(AUDD_URL, { method: "POST", body: form });
    if (!res.ok) {
      throw new Error(`AudD HTTP ${res.status}`);
    }
    return parseAuddResponse(await res.json());
  }
}
