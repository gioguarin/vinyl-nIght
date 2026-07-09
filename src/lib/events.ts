import { prisma } from "@/lib/db";

/** Look an event up by database id or slug (pages use slugs, APIs accept either). */
export function findEventByIdOrSlug(idOrSlug: string) {
  return prisma.event.findFirst({
    where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
    include: { artists: true, _count: { select: { rsvps: true } } },
  });
}

export function badRequest(message: string) {
  return Response.json({ error: "bad_request", message }, { status: 400 });
}

export function notFound(message = "Event not found") {
  return Response.json({ error: "not_found", message }, { status: 404 });
}
