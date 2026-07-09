import type { Artist, Event, Track } from "@prisma/client";
import type { PublicArtist, PublicEvent, PublicTrack, EventStatus } from "@/lib/types";

export function toPublicArtist(a: Artist): PublicArtist {
  return {
    id: a.id,
    name: a.name,
    bio: a.bio,
    links: Array.isArray(a.links) ? (a.links as string[]).filter((l) => typeof l === "string") : [],
    order: a.order,
  };
}

/** Public event shape — never includes hostKey. */
export function toPublicEvent(
  event: Event & { artists: Artist[]; _count?: { rsvps: number } },
): PublicEvent {
  return {
    id: event.id,
    slug: event.slug,
    title: event.title,
    description: event.description,
    venue: event.venue,
    coverImage: event.coverImage,
    startsAt: event.startsAt.toISOString(),
    endsAt: event.endsAt?.toISOString() ?? null,
    status: event.status as EventStatus,
    playlistUrl: event.playlistUrl,
    artists: [...event.artists].sort((a, b) => a.order - b.order).map(toPublicArtist),
    rsvpCount: event._count?.rsvps ?? 0,
  };
}

export function toPublicTrack(t: Track): PublicTrack {
  return {
    id: t.id,
    title: t.title,
    artist: t.artist,
    album: t.album,
    artworkUrl: t.artworkUrl,
    provider: t.provider,
    recognizedAt: t.recognizedAt.toISOString(),
    hidden: t.hidden,
  };
}
