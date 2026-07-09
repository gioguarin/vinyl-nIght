import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import { findEventByIdOrSlug } from "@/lib/events";
import { LiveFeed } from "@/components/LiveFeed";
import { StatusBadge } from "@/components/ui";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const event = await findEventByIdOrSlug(slug);
  return { title: event ? `${event.title} · Live — Vinyl Night` : "Vinyl Night" };
}

/** Full-screen live view — designed to be projected at the venue. */
export default async function LivePage({ params }: Props) {
  const { slug } = await params;
  const event = await findEventByIdOrSlug(slug);
  if (!event) notFound();

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between">
        <div>
          <Link href={`/e/${event.slug}`} className="text-xs text-fade hover:text-amber">
            ← event page
          </Link>
          <h1 className="text-2xl font-bold">{event.title}</h1>
        </div>
        <StatusBadge status={event.status} />
      </header>
      {event.status === "live" ? (
        <LiveFeed eventId={event.id} projector />
      ) : (
        <p className="rounded-xl border border-dashed border-seam p-10 text-center text-fade">
          {event.status === "upcoming" ? "The needle hasn't dropped yet." : "This event has ended."}
        </p>
      )}
    </div>
  );
}
