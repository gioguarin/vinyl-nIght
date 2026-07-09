import { prisma } from "@/lib/db";
import { badRequest, findEventByIdOrSlug, notFound } from "@/lib/events";

type Params = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: Params) {
  const { id } = await params;
  const event = await findEventByIdOrSlug(id);
  if (!event) return notFound();
  if (event.status === "ended") return badRequest("This event has ended");

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return badRequest("Invalid JSON body");
  }
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name) return badRequest("name is required");
  if (name.length > 80) return badRequest("name too long (max 80)");

  await prisma.rsvp.create({ data: { eventId: event.id, name } });
  const count = await prisma.rsvp.count({ where: { eventId: event.id } });
  return Response.json({ ok: true, rsvpCount: count }, { status: 201 });
}
