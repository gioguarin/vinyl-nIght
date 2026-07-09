/** A successful recognition result, normalized across providers. */
export interface Match {
  title: string;
  artist: string;
  album?: string;
  artworkUrl?: string;
  isrc?: string;
  spotifyId?: string;
  /** 0..1 where available; providers without scores may omit it. */
  confidence?: number;
  provider: "audd" | "acrcloud";
  /** Raw provider response, stored on RecognitionSample for debugging. */
  raw: unknown;
}

export interface RecognitionProvider {
  readonly name: string;
  /** Returns a Match, or null when the provider found nothing. Throws on transport errors. */
  recognize(audio: Buffer, mimeType: string): Promise<Match | null>;
}
