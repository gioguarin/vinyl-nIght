import { prisma } from "@/lib/db";
import { isHost, unauthorized } from "@/lib/auth";
import { badRequest, findEventByIdOrSlug, notFound } from "@/lib/events";
import { toPublicEvent } from "@/lib/serialize";
import { publish } from "@/lib/bus";

type Params = { params: Promise<{ id: string }> };

const STATUSES = ["upcoming", "live", "ended"] as const;

export async function GET(req: Request, { params }: Params) {
  const { id } = await params;
  const event = await findEventByIdOrSlug(id);
  if (!event) return notFound();
  const host = isHost(req, event);
  const spotifyConnected = host
    ? !!(await prisma.spotifyToken.findUnique({ where: { hostKey: event.hostKey } }))
    : undefined;
  return Response.json({ event: toPublicEvent(event), isHost: host, spotifyConnected });
}

export async function PATCH(req: Request, { params }: Params) {
  const { id } = await params;
  const event = await findEventByIdOrSlug(id);
  if (!event) return notFound();
  if (!isHost(req, event)) return unauthorized();

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return badRequest("Invalid JSON body");
  }

  const data: Record<string, unknown> = {};

  if (body.title !== undefined) {
    if (typeof body.title !== "string" || !body.title.trim()) return badRequest("title must be a non-empty string");
    if (body.title.length > 200) return badRequest("title too long (max 200)");
    data.title = body.title.trim();
  }
  for (const key of ["description", "venue", "coverImage"] as const) {
    if (body[key] !== undefined) {
      if (body[key] !== null && typeof body[key] !== "string") return badRequest(`${key} must be a string or null`);
      data[key] = typeof body[key] === "string" && (body[key] as string).trim() ? (body[key] as string).trim() : null;
    }
  }
  for (const key of ["startsAt", "endsAt"] as const) {
    if (body[key] !== undefined) {
      if (body[key] === null && key === "endsAt") {
        data[key] = null;
        continue;
      }
      const d = typeof body[key] === "string" ? new Date(body[key] as string) : null;
      if (!d || isNaN(d.getTime())) return badRequest(`${key} must be a valid date`);
      data[key] = d;
    }
  }
  if (body.status !== undefined) {
    if (typeof body.status !== "string" || !STATUSES.includes(body.status as (typeof STATUSES)[number])) {
      return badRequest(`status must be one of: ${STATUSES.join(", ")}`);
    }
    data.status = body.status;
    // Stamp endsAt when the event ends, unless explicitly provided.
    if (body.status === "ended" && body.endsAt === undefined && !event.endsAt) {
      data.endsAt = new Date();
    }
  }

  // Artists: replace-all semantics when provided.
  let artistsUpdate: { name: string; bio: string | null; links: string[]; order: number }[] | undefined;
  if (body.artists !== undefined) {
    if (!Array.isArray(body.artists)) return badRequest("artists must be an array");
    artistsUpdate = [];
    for (let i = 0; i < body.artists.length; i++) {
      const a = body.artists[i] as Record<string, unknown>;
      if (typeof a !== "object" || a === null || typeof a.name !== "string" || !a.name.trim()) {
        return badRequest("each artist needs a non-empty name");
      }
      artistsUpdate.push({
        name: a.name.trim(),
        bio: typeof a.bio === "string" && a.bio.trim() ? a.bio.trim() : null,
        links: Array.isArray(a.links) ? a.links.filter((l): l is string => typeof l === "string" && !!l.trim()) : [],
        order: typeof a.order === "number" ? a.order : i,
      });
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    if (artistsUpdate) {
      await tx.artist.deleteMany({ where: { eventId: event.id } });
      await tx.artist.createMany({ data: artistsUpdate.map((a) => ({ ...a, eventId: event.id })) });
    }
    return tx.event.update({
      where: { id: event.id },
      data,
      include: { artists: true, _count: { select: { rsvps: true } } },
    });
  });

  if (typeof data.status === "string" && data.status !== event.status) {
    publish(event.id, { type: "status", status: data.status });
  }

  return Response.json({ event: toPublicEvent(updated) });
}
