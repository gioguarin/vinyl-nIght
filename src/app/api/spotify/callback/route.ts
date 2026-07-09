import { cookies } from "next/headers";
import { exchangeCodeForHost } from "@/lib/spotify/client";

/** Spotify redirects here after consent; finish the code exchange. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const oauthError = url.searchParams.get("error");

  const jar = await cookies();
  const expectedState = jar.get("vn_spotify_state")?.value;
  const ctxRaw = jar.get("vn_spotify_ctx")?.value;
  jar.delete("vn_spotify_state");
  jar.delete("vn_spotify_ctx");

  let ctx: { slug: string; hostKey: string } | null = null;
  try {
    ctx = ctxRaw ? JSON.parse(ctxRaw) : null;
  } catch {
    ctx = null;
  }

  const back = (slugParams: string) => {
    const base = process.env.NEXT_PUBLIC_BASE_URL ?? url.origin;
    return Response.redirect(`${base}${slugParams}`, 302);
  };

  if (!ctx) {
    return back(`/host?spotify=error`);
  }
  const consolePath = `/host/e/${ctx.slug}?key=${ctx.hostKey}`;

  if (oauthError || !code || !state || state !== expectedState) {
    return back(`${consolePath}&spotify=error`);
  }

  try {
    await exchangeCodeForHost(code, ctx.hostKey);
  } catch {
    return back(`${consolePath}&spotify=error`);
  }
  return back(`${consolePath}&spotify=connected`);
}
