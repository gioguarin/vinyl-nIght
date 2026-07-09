import { randomBytes } from "crypto";
import { cookies } from "next/headers";
import { isHost } from "@/lib/auth";
import { findEventByIdOrSlug } from "@/lib/events";
import { buildAuthUrl, spotifyConfigured } from "@/lib/spotify/client";

/**
 * Kick off the Spotify authorization code flow for an event's host.
 * Context (slug + hostKey) stays in httpOnly cookies; only a random
 * state value round-trips through Spotify.
 */
export async function GET(req: Request) {
  if (!spotifyConfigured()) {
    return Response.json(
      { error: "not_configured", message: "Set SPOTIFY_CLIENT_ID / SPOTIFY_CLIENT_SECRET / SPOTIFY_REDIRECT_URI" },
      { status: 503 },
    );
  }
  const url = new URL(req.url);
  const slug = url.searchParams.get("event");
  if (!slug) {
    return Response.json({ error: "bad_request", message: "Missing ?event=" }, { status: 400 });
  }
  const event = await findEventByIdOrSlug(slug);
  if (!event || !isHost(req, event)) {
    return Response.json({ error: "unauthorized", message: "Valid hostKey required" }, { status: 401 });
  }

  const state = randomBytes(16).toString("base64url");
  const jar = await cookies();
  const cookieOpts = { httpOnly: true, sameSite: "lax" as const, path: "/", maxAge: 600 };
  jar.set("vn_spotify_state", state, cookieOpts);
  jar.set("vn_spotify_ctx", JSON.stringify({ slug: event.slug, hostKey: event.hostKey }), cookieOpts);

  return Response.redirect(buildAuthUrl(state), 302);
}
