import Link from "next/link";
import { prisma } from "@/lib/db";
import { toPublicEvent } from "@/lib/serialize";
import { fmtDateTime } from "@/lib/format";
import { StatusBadge } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function Home() {
  const events = await prisma.event.findMany({
    where: { status: { in: ["upcoming", "live"] } },
    include: { artists: true, _count: { select: { rsvps: true } } },
    orderBy: { startsAt: "asc" },
  });
  const list = events.map(toPublicEvent);

  return (
    <div className="space-y-10">
      <section className="pt-6 text-center">
        <div
          aria-hidden
          className="mx-auto mb-6 h-24 w-24 rounded-full border-4 border-groove bg-[radial-gradient(circle,var(--color-sleeve)_18%,var(--color-groove)_19%,var(--color-groove)_30%,#171209_31%)] shadow-[0_0_60px_-10px_var(--color-ember)] animate-spin-slow"
        >
          <div className="mx-auto mt-[38px] h-2 w-2 rounded-full bg-amber" />
        </div>
        <h1 className="text-3xl font-bold tracking-tight">Vinyl Night</h1>
        <p className="mx-auto mt-3 max-w-md text-fade">
          Listening parties with a live tracklist. A phone by the speakers hears the records, the
          room follows along, and everyone leaves with the playlist.
        </p>
        <Link
          href="/host"
          className="mt-6 inline-block rounded-lg bg-amber px-5 py-2.5 text-sm font-semibold text-wax hover:bg-ember transition-colors"
        >
          Host a night
        </Link>
      </section>

      <section>
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-widest text-fade">
          Upcoming nights
        </h2>
        {list.length === 0 ? (
          <p className="rounded-xl border border-dashed border-seam p-8 text-center text-sm text-fade">
            Nothing on the calendar yet. Be the first to host one.
          </p>
        ) : (
          <ul className="space-y-3">
            {list.map((e) => (
              <li key={e.id}>
                <Link
                  href={`/e/${e.slug}`}
                  className="block rounded-xl border border-seam bg-groove p-4 transition-colors hover:border-amber"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="font-semibold">{e.title}</div>
                      <div className="mt-1 text-sm text-fade">
                        {fmtDateTime(e.startsAt)}
                        {e.venue ? ` · ${e.venue}` : ""}
                      </div>
                      {e.artists.length > 0 && (
                        <div className="mt-1 text-xs text-fade/80">
                          with {e.artists.map((a) => a.name).join(", ")}
                        </div>
                      )}
                    </div>
                    <StatusBadge status={e.status} />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
