"use client";

import { useState } from "react";
import Link from "next/link";
import { Button, Card, Input, Label, Textarea } from "@/components/ui";

interface Created {
  slug: string;
  hostKey: string;
  title: string;
}

export default function HostCreatePage() {
  const [title, setTitle] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [venue, setVenue] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<Created | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          startsAt: new Date(startsAt).toISOString(),
          venue: venue || undefined,
          description: description || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message ?? "Failed to create event");
      // Remember the key locally so the console works without the URL param.
      localStorage.setItem(`vn:hostKey:${data.event.slug}`, data.hostKey);
      setCreated({ slug: data.event.slug, hostKey: data.hostKey, title: data.event.title });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create event");
    } finally {
      setBusy(false);
    }
  }

  if (created) {
    const publicUrl = `${window.location.origin}/e/${created.slug}`;
    const hostUrl = `${window.location.origin}/host/e/${created.slug}?key=${created.hostKey}`;
    return (
      <div className="mx-auto max-w-lg space-y-6">
        <h1 className="text-2xl font-bold">&ldquo;{created.title}&rdquo; is on 🎉</h1>
        <Card>
          <Label>Share with attendees</Label>
          <CopyRow value={publicUrl} />
        </Card>
        <Card className="border-amber/50">
          <Label>Your private host link — save it somewhere safe</Label>
          <CopyRow value={hostUrl} />
          <p className="mt-2 text-xs text-fade">
            Anyone with this link can manage the event. It cannot be recovered if lost.
          </p>
        </Card>
        <Link
          href={`/host/e/${created.slug}?key=${created.hostKey}`}
          className="inline-block rounded-lg bg-amber px-5 py-2.5 text-sm font-semibold text-wax hover:bg-ember"
        >
          Open host console →
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg">
      <h1 className="mb-6 text-2xl font-bold">Host a Vinyl Night</h1>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <Label htmlFor="title">Event title</Label>
          <Input
            id="title"
            required
            maxLength={200}
            placeholder="Basement Bossa Vol. 3"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="startsAt">Starts</Label>
          <Input
            id="startsAt"
            required
            type="datetime-local"
            value={startsAt}
            onChange={(e) => setStartsAt(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="venue">Venue (optional)</Label>
          <Input
            id="venue"
            placeholder="The listening room on 5th"
            value={venue}
            onChange={(e) => setVenue(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="description">Description (optional)</Label>
          <Textarea
            id="description"
            rows={4}
            placeholder="Bring a record, we'll spin a side each…"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>
        {error && <p className="text-sm text-red-400">{error}</p>}
        <Button type="submit" disabled={busy || !title || !startsAt} className="w-full">
          {busy ? "Creating…" : "Create event"}
        </Button>
      </form>
    </div>
  );
}

function CopyRow({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex gap-2">
      <Input readOnly value={value} onFocus={(e) => e.target.select()} className="font-mono text-xs" />
      <Button
        type="button"
        variant="ghost"
        onClick={async () => {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
      >
        {copied ? "✓" : "Copy"}
      </Button>
    </div>
  );
}
