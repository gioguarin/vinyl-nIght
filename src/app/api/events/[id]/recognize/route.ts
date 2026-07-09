import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { isHost, unauthorized } from "@/lib/auth";
import { badRequest, findEventByIdOrSlug, notFound } from "@/lib/events";
import { getRecognitionProvider, confidenceThreshold } from "@/lib/recognition";
import { decideDedupe, DEDUPE_WINDOW_MS } from "@/lib/dedupe";
import { publish } from "@/lib/bus";
import { toPublicTrack } from "@/lib/serialize";

type Params = { params: Promise<{ id: string }> };

/** ~12s of opus at browser bitrates is well under 1 MB; 5 MB is a generous cap. */
const MAX_AUDIO_BYTES = 5 * 1024 * 1024;

export async function POST(req: Request, { params }: Params) {
  const { id } = await params;
  const event = await findEventByIdOrSlug(id);
  if (!event) return notFound();
  if (!isHost(req, event)) return unauthorized();

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return badRequest("Expected multipart/form-data with an 'audio' file");
  }
  const file = form.get("audio");
  if (!(file instanceof Blob) || file.size === 0) {
    return badRequest("Missing 'audio' file");
  }
  if (file.size > MAX_AUDIO_BYTES) {
    return badRequest(`Audio too large (max ${MAX_AUDIO_BYTES / 1024 / 1024} MB)`);
  }

  const audio = Buffer.from(await file.arrayBuffer());
  const mimeType = file.type || "audio/webm";

  let provider;
  try {
    provider = getRecognitionProvider();
  } catch (err) {
    return Response.json(
      { error: "not_configured", message: err instanceof Error ? err.message : "Recognition not configured" },
      { status: 503 },
    );
  }

  let match;
  try {
    match = await provider.recognize(audio, mimeType);
  } catch (err) {
    // Log the failed sample, then surface the provider error to the listener UI.
    await prisma.recognitionSample.create({
      data: {
        eventId: event.id,
        matched: false,
        raw: { error: err instanceof Error ? err.message : String(err) },
      },
    });
    return Response.json(
      { error: "provider_error", message: err instanceof Error ? err.message : "Recognition failed" },
      { status: 502 },
    );
  }

  // Every sample gets logged, matched or not (PLAN.md §4 step 3).
  await prisma.recognitionSample.create({
    data: {
      eventId: event.id,
      matched: match !== null,
      raw: match ? (match.raw as Prisma.InputJsonValue) : Prisma.JsonNull,
    },
  });

  if (!match) {
    return Response.json({ matched: false });
  }

  const lastTrack = await prisma.track.findFirst({
    where: {
      eventId: event.id,
      hidden: false,
      recognizedAt: { gte: new Date(Date.now() - DEDUPE_WINDOW_MS) },
    },
    orderBy: { recognizedAt: "desc" },
  });

  const decision = decideDedupe(match, lastTrack, confidenceThreshold());
  if (!decision.insert) {
    return Response.json({
      matched: true,
      inserted: false,
      reason: decision.reason,
      match: { title: match.title, artist: match.artist },
    });
  }

  const track = await prisma.track.create({
    data: {
      eventId: event.id,
      title: match.title,
      artist: match.artist,
      album: match.album ?? null,
      artworkUrl: match.artworkUrl ?? null,
      isrc: match.isrc ?? null,
      spotifyId: match.spotifyId ?? null,
      provider: match.provider,
      confidence: match.confidence ?? null,
    },
  });

  const publicTrack = toPublicTrack(track);
  publish(event.id, { type: "track", track: publicTrack });

  return Response.json({ matched: true, inserted: true, track: publicTrack }, { status: 201 });
}
