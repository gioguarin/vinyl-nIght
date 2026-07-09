import { prisma } from "@/lib/db";
import { generateHostKey, slugify, slugSuffix } from "@/lib/ids";
import { toPublicEvent } from "@/lib/serialize";
import { badRequest } from "@/lib/events";

interface ArtistInput {
  name: string;
  bio?: string;
  links?: string[];
  order?: number;
}

export async function GET() {
  const events = await prisma.event.findMany({
    where: { status: { in: ["upcoming", "live"] } },
    include: { artists: true, _count: { select: { rsvps: true } } },
    orderBy: { startsAt: "asc" },
  });
  return Response.json({ events: events.map(toPublicEvent) });
}

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return badRequest("Invalid JSON body");
  }

  const title = typeof body.title === "string" ? body.title.trim() : "";
  if (!title) return badRequest("title is required");
  if (title.length > 200) return badRequest("title too long (max 200)");

  const startsAt = typeof body.startsAt === "string" ? new Date(body.startsAt) : null;
  if (!startsAt || isNaN(startsAt.getTime())) return badRequest("startsAt must be a valid date");

  const endsAt = typeof body.endsAt === "string" ? new Date(body.endsAt) : null;
  if (endsAt && isNaN(endsAt.getTime())) return badRequest("endsAt must be a valid date");

  const artists = parseArtists(body.artists);
  if (artists === null) return badRequest("artists must be a list of { name } objects");

  // Slug from title; add a random suffix on collision.
  let slug = slugify(title);
  if (await prisma.event.findUnique({ where: { slug } })) {
    slug = `${slug}-${slugSuffix()}`;
  }

  const hostKey = generateHostKey();
  const event = await prisma.event.create({
    data: {
      slug,
      title,
      description: strOrNull(body.description),
      venue: strOrNull(body.venue),
      coverImage: strOrNull(body.coverImage),
      startsAt,
      endsAt,
      hostKey,
      artists: {
        create: artists.map((a, i) => ({
          name: a.name,
          bio: a.bio ?? null,
          links: a.links ?? [],
          order: a.order ?? i,
        })),
      },
    },
    include: { artists: true, _count: { select: { rsvps: true } } },
  });

  // hostKey is returned exactly once, at creation time.
  return Response.json({ event: toPublicEvent(event), hostKey }, { status: 201 });
}

function strOrNull(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

function parseArtists(v: unknown): ArtistInput[] | null {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) return null;
  const out: ArtistInput[] = [];
  for (const item of v) {
    if (typeof item !== "object" || item === null) return null;
    const a = item as Record<string, unknown>;
    if (typeof a.name !== "string" || !a.name.trim()) return null;
    out.push({
      name: a.name.trim(),
      bio: typeof a.bio === "string" && a.bio.trim() ? a.bio.trim() : undefined,
      links: Array.isArray(a.links)
        ? a.links.filter((l): l is string => typeof l === "string" && !!l.trim())
        : undefined,
      order: typeof a.order === "number" ? a.order : undefined,
    });
  }
  return out;
}
