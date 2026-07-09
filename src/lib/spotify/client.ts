import { prisma } from "@/lib/db";

const ACCOUNTS_BASE = "https://accounts.spotify.com";
const API_BASE = "https://api.spotify.com/v1";
const SCOPES = "playlist-modify-public playlist-modify-private";

export function spotifyConfigured(): boolean {
  return !!(process.env.SPOTIFY_CLIENT_ID && process.env.SPOTIFY_CLIENT_SECRET && process.env.SPOTIFY_REDIRECT_URI);
}

export function buildAuthUrl(state: string): string {
  const params = new URLSearchParams({
    client_id: process.env.SPOTIFY_CLIENT_ID ?? "",
    response_type: "code",
    redirect_uri: process.env.SPOTIFY_REDIRECT_URI ?? "",
    scope: SCOPES,
    state,
  });
  return `${ACCOUNTS_BASE}/authorize?${params}`;
}

interface TokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
}

async function tokenRequest(body: URLSearchParams): Promise<TokenResponse> {
  const basic = Buffer.from(
    `${process.env.SPOTIFY_CLIENT_ID}:${process.env.SPOTIFY_CLIENT_SECRET}`,
  ).toString("base64");
  const res = await fetch(`${ACCOUNTS_BASE}/api/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
  });
  if (!res.ok) {
    throw new Error(`Spotify token endpoint returned ${res.status}`);
  }
  return res.json();
}

/** Exchange an authorization code and persist tokens keyed by hostKey. */
export async function exchangeCodeForHost(code: string, hostKey: string): Promise<void> {
  const token = await tokenRequest(
    new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: process.env.SPOTIFY_REDIRECT_URI ?? "",
    }),
  );
  if (!token.refresh_token) {
    throw new Error("Spotify did not return a refresh token");
  }
  const expiresAt = new Date(Date.now() + token.expires_in * 1000);
  await prisma.spotifyToken.upsert({
    where: { hostKey },
    create: { hostKey, accessToken: token.access_token, refreshToken: token.refresh_token, expiresAt },
    update: { accessToken: token.access_token, refreshToken: token.refresh_token, expiresAt },
  });
}

export async function hasSpotifyConnection(hostKey: string): Promise<boolean> {
  return !!(await prisma.spotifyToken.findUnique({ where: { hostKey } }));
}

/** Return a valid access token for this host, refreshing when close to expiry. */
export async function getAccessToken(hostKey: string): Promise<string | null> {
  const stored = await prisma.spotifyToken.findUnique({ where: { hostKey } });
  if (!stored) return null;
  if (stored.expiresAt.getTime() - Date.now() > 60_000) {
    return stored.accessToken;
  }
  const refreshed = await tokenRequest(
    new URLSearchParams({ grant_type: "refresh_token", refresh_token: stored.refreshToken }),
  );
  const expiresAt = new Date(Date.now() + refreshed.expires_in * 1000);
  await prisma.spotifyToken.update({
    where: { hostKey },
    data: {
      accessToken: refreshed.access_token,
      // Spotify may rotate the refresh token; keep the old one otherwise.
      refreshToken: refreshed.refresh_token ?? stored.refreshToken,
      expiresAt,
    },
  });
  return refreshed.access_token;
}

/** Fetch against the Spotify API with retry + jitter on 429/5xx. */
export async function spotifyFetch(
  accessToken: string,
  path: string,
  init: RequestInit = {},
  attempts = 3,
): Promise<Response> {
  let lastError: Error | null = null;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      const res = await fetch(`${API_BASE}${path}`, {
        ...init,
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
          ...init.headers,
        },
      });
      if (res.status === 429 || res.status >= 500) {
        const retryAfter = Number(res.headers.get("retry-after")) || 1;
        await sleep(retryAfter * 1000 + Math.random() * 500);
        lastError = new Error(`Spotify ${res.status} on ${path}`);
        continue;
      }
      return res;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      await sleep(2 ** attempt * 1000 + Math.random() * 500);
    }
  }
  throw lastError ?? new Error("Spotify request failed");
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}
