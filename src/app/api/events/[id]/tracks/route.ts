import { prisma } from "@/lib/db";
import { isHost } from "@/lib/auth";
import { findEventByIdOrSlug, notFound } from "@/lib/events";
import { toPublicTrack } from "@/lib/serialize";

type Params = { params: Promise<{ id: string }> };

/**
 * Polling fallback for the live feed and data source for the recap page.
 * Hosts (valid hostKey + ?includeHidden=1) also see hidden tracks.
 */
export async function GET(req: Request, { params }: Params) {
  const { id } = await params;
  const event = await findEventByIdOrSlug(id);
  if (!event) return notFound();

  const url = new URL(req.url);
  const includeHidden = url.searchParams.get("includeHidden") === "1" && isHost(req, event);

  const tracks = await prisma.track.findMany({
    where: { eventId: event.id, ...(includeHidden ? {} : { hidden: false }) },
    orderBy: { recognizedAt: "asc" },
  });

  return Response.json({
    status: event.status,
    playlistUrl: event.playlistUrl,
    tracks: tracks.map(toPublicTrack),
  });
}
