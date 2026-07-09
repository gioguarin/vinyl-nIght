import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { findEventByIdOrSlug } from "@/lib/events";
import { toPublicEvent } from "@/lib/serialize";
import { fmtDate, fmtDateTime } from "@/lib/format";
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
