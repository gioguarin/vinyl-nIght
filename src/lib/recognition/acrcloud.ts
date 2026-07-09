import { createHmac } from "crypto";
import type { Match, RecognitionProvider } from "@/lib/recognition/types";

interface AcrMusic {
  title?: string;
  album?: { name?: string };
  artists?: { name?: string }[];
  external_ids?: { isrc?: string };
  external_metadata?: { spotify?: { track?: { id?: string } } };
  score?: number;
}

interface AcrResponse {
  status?: { code?: number; msg?: string };
  metadata?: { music?: AcrMusic[] };
}

/** Map an ACRCloud identify response to a Match (or null for no match). */
export function parseAcrResponse(body: unknown): Match | null {
  if (typeof body !== "object" || body === null) {
    throw new Error("ACRCloud returned a non-object response");
  }
  const res = body as AcrResponse;
  const code = res.status?.code;
  if (code === 1001) return null; // no result
  if (code !== 0) {
    throw new Error(`ACRCloud error ${code ?? "?"}: ${res.status?.msg ?? "unknown"}`);
  }
  const music = res.metadata?.music?.[0];
  if (!music?.title || !music.artists?.length) return null;

  return {
    title: music.title,
    artist: music.artists.map((a) => a.name).filter(Boolean).join(", "),
    album: music.album?.name || undefined,
    isrc: music.external_ids?.isrc || undefined,
    spotifyId: music.external_metadata?.spotify?.track?.id || undefined,
    confidence: typeof music.score === "number" ? music.score / 100 : undefined,
    provider: "acrcloud",
    raw: body,
  };
}

export class AcrCloudProvider implements RecognitionProvider {
  readonly name = "acrcloud";

  constructor(
    private readonly host: string,
    private readonly accessKey: string,
    private readonly accessSecret: string,
  ) {
    if (!host || !accessKey || !accessSecret) {
      throw new Error("ACRCLOUD_HOST / ACRCLOUD_ACCESS_KEY / ACRCLOUD_ACCESS_SECRET must be set");
    }
  }

  async recognize(audio: Buffer, mimeType: string): Promise<Match | null> {
    const httpMethod = "POST";
    const uri = "/v1/identify";
    const dataType = "audio";
    const signatureVersion = "1";
    const timestamp = Math.floor(Date.now() / 1000).toString();

    const stringToSign = [httpMethod, uri, this.accessKey, dataType, signatureVersion, timestamp].join("\n");
    const signature = createHmac("sha1", this.accessSecret).update(stringToSign).digest("base64");

    const form = new FormData();
    form.append("access_key", this.accessKey);
    form.append("data_type", dataType);
    form.append("signature_version", signatureVersion);
    form.append("signature", signature);
    form.append("timestamp", timestamp);
    form.append("sample_bytes", String(audio.length));
    form.append("sample", new Blob([new Uint8Array(audio)], { type: mimeType }), "sample.webm");

    const res = await fetch(`https://${this.host}${uri}`, { method: "POST", body: form });
    if (!res.ok) {
      throw new Error(`ACRCloud HTTP ${res.status}`);
    }
    return parseAcrResponse(await res.json());
  }
}
