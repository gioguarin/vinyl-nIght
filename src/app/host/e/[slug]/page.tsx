"use client";

import { Suspense, use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { PublicEvent } from "@/lib/types";
import { useHostKey } from "@/lib/useHostKey";
import { Button, Card, Input, Label, StatusBadge, Textarea } from "@/components/ui";
import { TrackManager } from "@/components/TrackManager";
import { SpotifyExport } from "@/components/SpotifyExport";

type Props = { params: Promise<{ slug: string }> };

export default function HostConsolePage({ params }: Props) {
  const { slug } = use(params);
  return (
    <Suspense>
      <HostConsole slug={slug} />
    </Suspense>
  );
}

interface ArtistDraft {
  name: string;
  bio: string;
  links: string; // comma-separated in the editor
}

function HostConsole({ slug }: { slug: string }) {
  const hostKey = useHostKey(slug);
  const [event, setEvent] = useState<PublicEvent | null>(null);
  const [fetchDenied, setFetchDenied] = useState(false);
  const [loading, setLoading] = useState(true);
  const [spotifyConnected, setSpotifyConnected] = useState(false);
  const denied = hostKey === null || fetchDenied;

  const load = useCallback(async () => {
    if (!hostKey) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/events/${slug}`, { headers: { "x-host-key": hostKey } });
      if (!res.ok) {
        setFetchDenied(true);
        return;
      }
      const data = await res.json();
      if (!data.isHost) {
        setFetchDenied(true);
        return;
      }
      setEvent(data.event);
      setSpotifyConnected(!!data.spotifyConnected);
    } finally {
      setLoading(false);
    }
  }, [slug, hostKey]);

  useEffect(() => {
    if (typeof hostKey !== "string") return; // resolving, or denied (derived above)
    void load();
  }, [hostKey, load]);

  if (denied) {
    return (
      <Card className="mx-auto max-w-md text-center">
        <h1 className="text-lg font-semibold">Host access required</h1>
        <p className="mt-2 text-sm text-fade">
          Open this page using your private host link (the one with <code>?key=…</code>). If you
          lost it, the event can no longer be managed.
        </p>
      </Card>
    );
  }
  if (loading || !event || !hostKey) {
    return <p className="text-center text-fade">Loading console…</p>;
  }
  return (
    <ConsoleBody
      event={event}
      hostKey={hostKey}
      spotifyConnected={spotifyConnected}
      onChange={setEvent}
    />
  );
}

function ConsoleBody({
  event,
  hostKey,
  spotifyConnected,
  onChange,
}: {
  event: PublicEvent;
  hostKey: string;
  spotifyConnected: boolean;
  onChange: (e: PublicEvent) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function patch(body: Record<string, unknown>): Promise<boolean> {
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/events/${event.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "x-host-key": hostKey },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage(data.message ?? "Save failed");
        return false;
      }
      onChange(data.event);
      setMessage("Saved ✓");
      setTimeout(() => setMessage(null), 2000);
      return true;
    } catch {
      setMessage("Network error — try again");
      return false;
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-widest text-fade">Host console</p>
          <h1 className="text-2xl font-bold">{event.title}</h1>
        </div>
        <StatusBadge status={event.status} />
      </header>

      <ShareLinks event={event} hostKey={hostKey} />
      <DetailsEditor event={event} saving={saving} onSave={patch} />
      <LineupEditor event={event} saving={saving} onSave={patch} />

      {message && (
        <p className={`text-sm ${message.includes("✓") ? "text-signal" : "text-red-400"}`}>{message}</p>
      )}

      <Card>
        <Label>Event day</Label>
        <p className="text-sm text-fade">
          RSVPs so far: <span className="text-cream">{event.rsvpCount}</span>
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {event.status === "upcoming" && (
            <Button disabled={saving} onClick={() => patch({ status: "live" })}>
              ● Go live
            </Button>
          )}
          {event.status === "live" && (
            <>
              <Button variant="danger" disabled={saving} onClick={() => patch({ status: "ended" })}>
                End event
              </Button>
              <Link
                href={`/e/${event.slug}/live`}
                className="rounded-lg border border-seam px-4 py-2 text-sm hover:border-amber hover:text-amber"
              >
                Live view →
              </Link>
            </>
          )}
          {event.status === "ended" && (
            <Button variant="ghost" disabled={saving} onClick={() => patch({ status: "live" })}>
              Re-open (back to live)
            </Button>
          )}
          <Link
            href={`/host/e/${event.slug}/listen?key=${hostKey}`}
            className="rounded-lg border border-seam px-4 py-2 text-sm hover:border-amber hover:text-amber"
          >
            Open listener →
          </Link>
        </div>
      </Card>

      {event.status !== "upcoming" && <TrackManager eventId={event.id} hostKey={hostKey} />}

      {event.status !== "upcoming" && (
        <SpotifyExport
          eventSlug={event.slug}
          eventId={event.id}
          hostKey={hostKey}
          connected={spotifyConnected}
          playlistUrl={event.playlistUrl}
        />
      )}
    </div>
  );
}

function ShareLinks({ event, hostKey }: { event: PublicEvent; hostKey: string }) {
  // Only mounts client-side (after the console fetch), so window is available.
  const [origin] = useState(() => (typeof window === "undefined" ? "" : window.location.origin));
  if (!origin) return null;
  return (
    <Card>
      <Label>Links</Label>
      <div className="space-y-2 text-sm">
        <LinkRow label="Public page" url={`${origin}/e/${event.slug}`} />
        <LinkRow label="Host console" url={`${origin}/host/e/${event.slug}?key=${hostKey}`} />
      </div>
    </Card>
  );
}

function LinkRow({ label, url }: { label: string; url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center gap-2">
      <span className="w-28 shrink-0 text-xs text-fade">{label}</span>
      <span className="min-w-0 flex-1 truncate font-mono text-xs">{url}</span>
      <button
        className="shrink-0 text-xs text-amber hover:underline"
        onClick={async () => {
          await navigator.clipboard.writeText(url);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
      >
        {copied ? "✓" : "copy"}
      </button>
    </div>
  );
}

function DetailsEditor({
  event,
  saving,
  onSave,
}: {
  event: PublicEvent;
  saving: boolean;
  onSave: (body: Record<string, unknown>) => Promise<boolean>;
}) {
  const [title, setTitle] = useState(event.title);
  const [venue, setVenue] = useState(event.venue ?? "");
  const [description, setDescription] = useState(event.description ?? "");
  const [startsAt, setStartsAt] = useState(toLocalInput(event.startsAt));

  return (
    <Card>
      <Label>Event details</Label>
      <div className="space-y-3">
        <Input value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} aria-label="Title" />
        <Input
          type="datetime-local"
          value={startsAt}
          onChange={(e) => setStartsAt(e.target.value)}
          aria-label="Starts at"
        />
        <Input placeholder="Venue" value={venue} onChange={(e) => setVenue(e.target.value)} aria-label="Venue" />
        <Textarea
          rows={3}
          placeholder="Description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          aria-label="Description"
        />
        <Button
          disabled={saving || !title.trim() || !startsAt}
          onClick={() =>
            onSave({
              title,
              venue: venue || null,
              description: description || null,
              startsAt: new Date(startsAt).toISOString(),
            })
          }
        >
          Save details
        </Button>
      </div>
    </Card>
  );
}

function LineupEditor({
  event,
  saving,
  onSave,
}: {
  event: PublicEvent;
  saving: boolean;
  onSave: (body: Record<string, unknown>) => Promise<boolean>;
}) {
  const [artists, setArtists] = useState<ArtistDraft[]>(
    event.artists.map((a) => ({ name: a.name, bio: a.bio ?? "", links: a.links.join(", ") })),
  );
  const [dirty, setDirty] = useState(false);

  function update(i: number, field: keyof ArtistDraft, value: string) {
    setArtists((prev) => prev.map((a, j) => (j === i ? { ...a, [field]: value } : a)));
    setDirty(true);
  }
  function move(i: number, dir: -1 | 1) {
    setArtists((prev) => {
      const next = [...prev];
      const j = i + dir;
      if (j < 0 || j >= next.length) return prev;
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
    setDirty(true);
  }

  async function save() {
    const ok = await onSave({
      artists: artists
        .filter((a) => a.name.trim())
        .map((a, i) => ({
          name: a.name.trim(),
          bio: a.bio.trim() || undefined,
          links: a.links
            .split(",")
            .map((l) => l.trim())
            .filter(Boolean),
          order: i,
        })),
    });
    if (ok) setDirty(false);
  }

  return (
    <Card>
      <Label>Lineup</Label>
      <div className="space-y-4">
        {artists.map((a, i) => (
          <div key={i} className="rounded-lg border border-seam p-3">
            <div className="flex items-center gap-2">
              <Input
                placeholder="Artist name"
                value={a.name}
                onChange={(e) => update(i, "name", e.target.value)}
              />
              <button className="px-1 text-fade hover:text-amber" onClick={() => move(i, -1)} aria-label="Move up">↑</button>
              <button className="px-1 text-fade hover:text-amber" onClick={() => move(i, 1)} aria-label="Move down">↓</button>
              <button
                className="px-1 text-fade hover:text-red-400"
                onClick={() => {
                  setArtists((prev) => prev.filter((_, j) => j !== i));
                  setDirty(true);
                }}
                aria-label="Remove artist"
              >
                ✕
              </button>
            </div>
            <Textarea
              className="mt-2"
              rows={2}
              placeholder="Short bio (optional)"
              value={a.bio}
              onChange={(e) => update(i, "bio", e.target.value)}
            />
            <Input
              className="mt-2"
              placeholder="Links, comma-separated (https://…)"
              value={a.links}
              onChange={(e) => update(i, "links", e.target.value)}
            />
          </div>
        ))}
        <div className="flex gap-2">
          <Button
            variant="ghost"
            onClick={() => {
              setArtists((prev) => [...prev, { name: "", bio: "", links: "" }]);
              setDirty(true);
            }}
          >
            + Add artist
          </Button>
          <Button disabled={saving || !dirty} onClick={save}>
            Save lineup
          </Button>
        </div>
      </div>
    </Card>
  );
}

/** ISO string → value for <input type="datetime-local"> in the local timezone. */
function toLocalInput(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
