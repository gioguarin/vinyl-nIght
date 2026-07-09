# Vinyl Night 🎶

**Live at [vinyl-night.vercel.app](https://vinyl-night.vercel.app)**

A lightweight listening-party app. A phone near the speakers samples the room every 60 seconds, recognizes what's spinning, and builds the tracklist in real time. Attendees follow a live "Now Playing" feed on the event page, and the night ends with a one-click Spotify playlist export and a permanent recap page.

Built with Next.js (App Router), TypeScript, Tailwind, Prisma (SQLite in dev), and Vitest. See `PLAN.md` for the full design.

## How a night works

1. **Create** an event at `/host` — you get a public link to share and a private host link (keep it safe; it can't be recovered).
2. **Share** `/e/[slug]` — details, lineup, and a no-login RSVP.
3. **Go live** from the host console, then open the **Listener** (`/host/e/[slug]/listen`) on a phone near the speakers. It records a 12s clip every 60s, recognizes it, dedupes, and appends to the tracklist.
4. Attendees watch the tracklist update live on the event page (SSE, with polling fallback). `/e/[slug]/live` is a full-screen view that looks good projected.
5. **End** the event, connect Spotify, and **export** the playlist. The event page becomes a permanent recap with the tracklist and playlist link.

## Setup

```bash
npm install
cp .env.example .env        # then fill in the values below
npx prisma migrate dev      # creates dev.db and applies migrations
npm run dev
```

### Environment variables

| Variable | What it is |
|---|---|
| `DATABASE_URL` | `file:./dev.db` for dev; a Postgres URL in prod (switch `provider` in `prisma/schema.prisma`) |
| `AUDD_API_TOKEN` | AudD API token — sign up at [audd.io](https://audd.io). The free tier is small; budget for event nights. |
| `RECOGNITION_PROVIDER` | `audd` (default) or `acrcloud` |
| `CONFIDENCE_THRESHOLD` | Skip matches scored below this (0–1, default `0.6`). Only applies when the provider returns a score. |
| `ACRCLOUD_HOST` / `ACRCLOUD_ACCESS_KEY` / `ACRCLOUD_ACCESS_SECRET` | Only if using the ACRCloud fallback provider |
| `SPOTIFY_CLIENT_ID` / `SPOTIFY_CLIENT_SECRET` | From your app at [developer.spotify.com/dashboard](https://developer.spotify.com/dashboard) |
| `SPOTIFY_REDIRECT_URI` | Must exactly match a redirect URI registered on the Spotify app, e.g. `http://localhost:3000/api/spotify/callback` |
| `NEXT_PUBLIC_BASE_URL` | Public origin of the app, used for OAuth redirects |

### Spotify app setup

Create an app in the Spotify developer dashboard with the redirect URI above. **New Spotify apps run in development mode**: only users you explicitly allowlist in the dashboard (up to 25) can authorize. That's fine for v1 — add the host's Spotify account under *User Management*. Request an extension from Spotify if you ever need arbitrary hosts.

### AudD signup

Get a token at [audd.io](https://audd.io) (they have a free trial tier). Recognition is one multipart POST per sample; responses include ISRC and Spotify IDs when known, which is what makes playlist export nearly free.

## Testing

```bash
npm test        # Vitest: dedupe, normalization, provider parsing, export matcher, API auth
npm run lint
npm run build
```

External APIs are never hit in tests — provider parsers and the export matcher are tested against fixtures/mocks.

## Deploying

The database is **PostgreSQL** (`DATABASE_URL`). For local dev, point it at any Postgres — a free [Neon](https://neon.tech) database works fine (or switch the provider in `prisma/schema.prisma` back to `sqlite` locally).

The live feed uses **Server-Sent Events**, which want a long-lived Node process:

- **Persistent Node host (Linode/Akamai, Fly, Railway — recommended):** `npm run build && npm start` (start applies migrations first). Single instance only — the SSE bus is in-memory (multi-instance would need Redis pub/sub, deliberately out of v1 scope).
- **Vercel:** import the repo, then in the project add a Postgres database (Storage → Neon) so `DATABASE_URL` is set; the `vercel-build` script applies migrations during build. Function timeouts kill long SSE streams, so the live feed automatically uses 20-second polling on `*.vercel.app` hosts (or anywhere with `NEXT_PUBLIC_FORCE_POLLING=1`).

## Security notes (v1 tradeoffs)

- Host identity is a **bearer `hostKey` in a URL** — anyone with the host link controls the event. Acceptable for v1 with a trusted host; real auth is the upgrade path.
- Audio uploads are capped at 5 MB and require the hostKey; every sample (matched or not) is logged to `RecognitionSample` for debugging.
- Spotify tokens are stored server-side keyed by hostKey; only a random state value round-trips through the OAuth redirect.

## Test night checklist

- Phone on charger, wake lock confirmed (the listener shows it in the log), positioned near a speaker
- Play 3–4 records including one obscure pressing — expect a graceful no-match gap
- Second phone on the live feed over cellular (not venue wifi)
- Kill/restore wifi on the listener mid-event — verify backoff + recovery in the log
- Export the playlist; check track order and the unmatched list
