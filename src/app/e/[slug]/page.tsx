import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { findEventByIdOrSlug } from "@/lib/events";
import { toPublicEvent, toPublicTrack } from "@/lib/serialize";
import { fmtDate, fmtDateTime, timeAgo } from "@/lib/format";
import Link from "next/link";
import { StatusBadge } from "@/components/ui";
import { RsvpForm } from "@/components/RsvpForm";
import { LiveFeed } from "@/components/LiveFeed";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const event = await findEventByIdOrSlug(slug);
  return { title: event ? `${event.title} — Vinyl Night` : "Vinyl Night" };
}

export default async function EventPage({ params }: Props) {
  const { slug } = await params;
  const raw = await findEventByIdOrSlug(slug);
  if (!raw) notFound();
  const event = toPublicEvent(raw);

  // Recap data: the permanent tracklist for ended events.
  const recapTracks =
    event.status === "ended"
      ? (
          await prisma.track.findMany({
            where: { eventId: event.id, hidden: false },
            orderBy: { recognizedAt: "asc" },
          })
        ).map(toPublicTrack)
      : [];

  return (
    <div className="space-y-8">
      {event.coverImage && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={event.coverImage}
          alt=""
          className="h-48 w-full rounded-xl border border-seam object-cover"
        />
      )}

      <header>
        <div className="flex items-start justify-between gap-3">
          <h1 className="text-3xl font-bold tracking-tight">{event.title}</h1>
          <StatusBadge status={event.status} />
        </div>
        <p className="mt-2 text-fade">
          {fmtDate(event.startsAt)} · {fmtDateTime(event.startsAt).split(", ").pop()}
          {event.venue ? ` · ${event.venue}` : ""}
        </p>
        {event.description && (
          <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-cream/90">
            {event.description}
          </p>
        )}
      </header>

      {event.status === "live" && (
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-widest text-fade">
              Tonight&apos;s tracklist
            </h2>
            <Link href={`/e/${event.slug}/live`} className="text-xs text-amber hover:underline">
              full-screen view →
            </Link>
          </div>
          <LiveFeed eventId={event.id} />
        </section>
      )}

      {event.status === "ended" && (
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-widest text-fade">
              The tracklist
            </h2>
            {event.playlistUrl && (
              <a
                href={event.playlistUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-lg bg-[#1db954] px-3 py-1.5 text-xs font-semibold text-black hover:opacity-90"
              >
                Listen on Spotify ↗
              </a>
            )}
          </div>
          {recapTracks.length === 0 ? (
            <p className="rounded-xl border border-dashed border-seam p-8 text-center text-sm text-fade">
              No tracks were recognized at this event.
            </p>
          ) : (
            <ol className="space-y-2">
              {recapTracks.map((t, i) => (
                <li key={t.id} className="flex items-center gap-3 rounded-lg border border-seam bg-groove p-3">
                  <span className="w-6 shrink-0 text-right font-mono text-xs text-fade/60">{i + 1}</span>
                  {t.artworkUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={t.artworkUrl} alt="" className="h-10 w-10 rounded object-cover" />
                  ) : (
                    <div className="h-10 w-10 rounded bg-sleeve" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{t.title}</div>
                    <div className="truncate text-xs text-fade">
                      {t.artist}
                      {t.album ? ` · ${t.album}` : ""}
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}

      {event.artists.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-widest text-fade">Lineup</h2>
          <ul className="space-y-2">
            {event.artists.map((a) => (
              <li key={a.id} className="rounded-xl border border-seam bg-groove p-4">
                <div className="font-semibold">{a.name}</div>
                {a.bio && <p className="mt-1 text-sm text-fade">{a.bio}</p>}
                {a.links.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {a.links.map((l) => (
                      <a
                        key={l}
                        href={l}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-amber underline-offset-2 hover:underline"
                      >
                        {linkLabel(l)}
                      </a>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {event.status !== "ended" && (
        <section className="rounded-xl border border-seam bg-groove p-4">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-widest text-fade">
            Coming?
          </h2>
          <RsvpForm eventId={event.id} initialCount={event.rsvpCount} />
        </section>
      )}
    </div>
  );
}

function linkLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
