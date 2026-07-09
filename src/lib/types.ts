/** DTO shapes shared between API routes and client components. */

export interface PublicArtist {
  id: string;
  name: string;
  bio: string | null;
  links: string[];
  order: number;
}

export type EventStatus = "upcoming" | "live" | "ended";

export interface PublicEvent {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  venue: string | null;
  coverImage: string | null;
  startsAt: string; // ISO
  endsAt: string | null;
  status: EventStatus;
  playlistUrl: string | null;
  artists: PublicArtist[];
  rsvpCount: number;
}

export interface PublicTrack {
  id: string;
  title: string;
  artist: string;
  album: string | null;
  artworkUrl: string | null;
  provider: string;
  recognizedAt: string; // ISO
  hidden: boolean;
}

export interface ApiError {
  error: string;
  message: string;
}
