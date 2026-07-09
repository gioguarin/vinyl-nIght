import { prisma } from "@/lib/db";
import { isHost, unauthorized } from "@/lib/auth";
import { badRequest } from "@/lib/events";
import { publish } from "@/lib/bus";
import { toPublicTrack } from "@/lib/serialize";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Params) {
  const { id } = await params;
  const track = await prisma.track.findUnique({ where: { id }, include: { event: true } });
  if (!track) {
    return Response.json({ error: "not_found", message: "Track not found" }, { status: 404 });
  }
  if (!isHost(req, track.event)) return unauthorized();

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return badRequest("Invalid JSON body");
  }

  const data: Record<string, unknown> = {};
  if (body.hidden !== undefined) {
    if (typeof body.hidden !== "boolean") return badRequest("hidden must be a boolean");
    data.hidden = body.hidden;
  }
  for (const key of ["title", "artist"] as const) {
    if (body[key] !== undefined) {
      if (typeof body[key] !== "string" || !(body[key] as string).trim()) {
        return badRequest(`${key} must be a non-empty string`);
      }
      data[key] = (body[key] as string).trim();
    }
  }
  if (Object.keys(data).length === 0) return badRequest("Nothing to update");

  const updated = await prisma.track.update({ where: { id }, data });
  const publicTrack = toPublicTrack(updated);
  publish(track.eventId, { type: "track_updated", track: publicTrack });

  return Response.json({ track: publicTrack });
}
