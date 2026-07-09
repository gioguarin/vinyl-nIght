import type { RecognitionProvider } from "@/lib/recognition/types";
import { AuddProvider } from "@/lib/recognition/audd";
import { AcrCloudProvider } from "@/lib/recognition/acrcloud";

/** Build the provider selected by RECOGNITION_PROVIDER (default: audd). */
export function getRecognitionProvider(): RecognitionProvider {
  const which = (process.env.RECOGNITION_PROVIDER ?? "audd").toLowerCase();
  switch (which) {
    case "audd":
      return new AuddProvider(process.env.AUDD_API_TOKEN ?? "");
    case "acrcloud":
      return new AcrCloudProvider(
        process.env.ACRCLOUD_HOST ?? "",
        process.env.ACRCLOUD_ACCESS_KEY ?? "",
        process.env.ACRCLOUD_ACCESS_SECRET ?? "",
      );
    default:
      throw new Error(`Unknown RECOGNITION_PROVIDER: ${which}`);
  }
}

export function confidenceThreshold(): number {
  const raw = process.env.CONFIDENCE_THRESHOLD;
  const parsed = raw ? Number(raw) : NaN;
  return Number.isFinite(parsed) ? parsed : 0.6;
}
