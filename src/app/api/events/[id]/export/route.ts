import { prisma } from "@/lib/db";
import { isHost, unauthorized } from "@/lib/auth";
import { badRequest, findEventByIdOrSlug, notFound } from "@/lib/events";
import { getAccessToken, spotifyFetch } from "@/lib/spotify/client";
import { matchTrackToSpotify, type MatchResult } from "@/lib/spotify/matcher";

type Params = { params: Promise<{ id: string }> };

/** Create a Spotify playlist from the event's visible tracks (PLAN.md §4). */
export async function POST(req: Request, { params }: Params) {
  const { id } = await params;
  const event = await findEventByIdOrSlug(id);
  if (!event) return notFound();
  if (!isHost(req, event)) return unauthorized();

  const accessToken = await getAccessToken(event.hostKey).catch(() => null);
  if (!accessToken) {
    return Response.json(
      { error: "spotify_not_connected", message: "Connect Spotify first" },
      { status: 409 },
    );
  }

  const tracks = await prisma.track.findMany({
    where: { eventId: event.id, hidden: false },
    orderBy: { recognizedAt: "asc" },
  });
  if (tracks.length === 0) return badRequest("No visible tracks to export");

  const search = async (query: string): Promise<string | null> => {
    const res = await spotifyFetch(
      accessToken,
      `/search?${new URLSearchParams({ q: query, type: "track", limit: "1" })}`,
    );
    if (!res.ok) return null;
    const data = await res.json();
    return data.tracks?.items?.[0]?.id ?? null;
  };

  const matched: MatchResult[] = [];
  const unmatched: { trackId: string; title: string; artist: string }[] = [];
  for (const t of tracks) {
    const result = await matchTrackToSpotify(
      { id: t.id, title: t.title, artist: t.artist, spotifyId: t.spotifyId, isrc: t.isrc },
      search,
    );
    if (result) matched.push(result);
    else unmatched.push({ trackId: t.id, title: t.title, artist: t.artist });
  }
  if (matched.length === 0) {
    return Response.json(
      { error: "nothing_matched", message: "No tracks could be matched on Spotify", unmatched },
      { status: 422 },
    );
  }

  const meRes = await spotifyFetch(accessToken, "/me");
  if (!meRes.ok) {
    return Response.json({ error: "spotify_error", message: "Could not load Spotify profile" }, { status: 502 });
  }
  const me = await meRes.json();

  const playlistName = `${event.title} — ${event.startsAt.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  })}`;
  const createRes = await spotifyFetch(accessToken, `/users/${encodeURIComponent(me.id)}/playlists`, {
    method: "POST",
    body: JSON.stringify({
      name: playlistName,
      public: false,
      description: "Recognized live at a Vinyl Night listening party",
    }),
  });
  if (!createRes.ok) {
    return Response.json({ error: "spotify_error", message: "Playlist creation failed" }, { status: 502 });
  }
  const playlist = await createRes.json();

  // Add URIs in recognizedAt order, 100 per request (API limit).
  for (let i = 0; i < matched.length; i += 100) {
    const batch = matched.slice(i, i + 100).map((m) => m.uri);
    const addRes = await spotifyFetch(accessToken, `/playlists/${playlist.id}/tracks`, {
      method: "POST",
      body: JSON.stringify({ uris: batch }),
    });
    if (!addRes.ok) {
      return Response.json(
        { error: "spotify_error", message: `Failed adding tracks (batch ${i / 100 + 1})` },
        { status: 502 },
      );
    }
  }

  const playlistUrl: string = playlist.external_urls?.spotify ?? `https://open.spotify.com/playlist/${playlist.id}`;
  await prisma.event.update({ where: { id: event.id }, data: { playlistUrl } });

  return Response.json({
    playlistUrl,
    playlistName,
    matchedCount: matched.length,
    unmatched,
  });
}
