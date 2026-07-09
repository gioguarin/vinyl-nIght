"use client";

import { useCallback, useEffect, useState } from "react";
import type { PublicTrack } from "@/lib/types";
import { Button, Card, Label } from "@/components/ui";
import { timeAgo } from "@/lib/format";

/** Host-side tracklist: shows hidden tracks too, with hide/unhide toggles. */
export function TrackManager({ eventId, hostKey }: { eventId: string; hostKey: string }) {
  const [tracks, setTracks] = useState<PublicTrack[]>([]);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch(`/api/events/${eventId}/tracks?includeHidden=1`, {
      headers: { "x-host-key": hostKey },
    });
    if (res.ok) {
      const data = await res.json();
      setTracks([...data.tracks].reverse()); // newest first
    }
    setLoaded(true);
  }, [eventId, hostKey]);

  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), 30_000);
    return () => clearInterval(t);
  }, [load]);

  async function toggleHidden(track: PublicTrack) {
    const res = await fetch(`/api/tracks/${track.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "x-host-key": hostKey },
      body: JSON.stringify({ hidden: !track.hidden }),
    });
    if (res.ok) {
      const data = await res.json();
      setTracks((prev) => prev.map((t) => (t.id === track.id ? data.track : t)));
    }
  }

  return (
    <Card>
      <div className="flex items-center justify-between">
        <Label>Tracklist ({tracks.filter((t) => !t.hidden).length} visible)</Label>
        <Button variant="ghost" className="px-2 py-1 text-xs" onClick={() => void load()}>
          Refresh
        </Button>
      </div>
      {!loaded ? (
        <p className="text-sm text-fade">Loading…</p>
      ) : tracks.length === 0 ? (
        <p className="text-sm text-fade">No tracks recognized yet.</p>
      ) : (
        <ul className="space-y-2">
          {tracks.map((t) => (
            <li
              key={t.id}
              className={`flex items-center gap-3 rounded-lg border border-seam p-2 ${t.hidden ? "opacity-40" : ""}`}
            >
              {t.artworkUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={t.artworkUrl} alt="" className="h-9 w-9 rounded object-cover" />
              ) : (
                <div className="h-9 w-9 rounded bg-sleeve" />
              )}
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{t.title}</div>
                <div className="truncate text-xs text-fade">
                  {t.artist} · {timeAgo(t.recognizedAt)}
                </div>
              </div>
              <button
                onClick={() => void toggleHidden(t)}
                className={`shrink-0 rounded px-2 py-1 text-xs ${
                  t.hidden ? "text-signal hover:bg-sleeve" : "text-fade hover:bg-sleeve hover:text-red-400"
                }`}
              >
                {t.hidden ? "unhide" : "hide"}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
