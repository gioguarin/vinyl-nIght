import { getRecognitionProvider, confidenceThreshold } from "@/lib/recognition";

/**
 * Lightweight config check for the listener page. Reports whether the
 * selected recognition provider has its credentials set — never the
 * credentials themselves.
 */
export async function GET() {
  const requested = (process.env.RECOGNITION_PROVIDER ?? "audd").toLowerCase();
  try {
    const provider = getRecognitionProvider();
    return Response.json({
      provider: provider.name,
      configured: true,
      threshold: confidenceThreshold(),
    });
  } catch (err) {
    return Response.json({
      provider: requested,
      configured: false,
      message: err instanceof Error ? err.message : "Recognition not configured",
    });
  }
}
