"use client";

import { useState } from "react";
import { Button, Card, Label } from "@/components/ui";

interface ExportResult {
  playlistUrl: string;
  playlistName: string;
  matchedCount: number;
  unmatched: { trackId: string; title: string; artist: string }[];
}

export function SpotifyExport({
  eventSlug,
  eventId,
  hostKey,
  connected,
  playlistUrl,
}: {
  eventSlug: string;
  eventId: string;
  hostKey: string;
  connected: boolean;
  playlistUrl: string | null;
}) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ExportResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function exportPlaylist() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/events/${eventId}/export`, {
        method: "POST",
        headers: { "x-host-key": hostKey },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message ?? "Export failed");
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed");
    } finally {
      setBusy(false);
    }
  }

  const url = result?.playlistUrl ?? playlistUrl;

  return (
    <Card>
      <Label>Spotify playlist</Label>
      {!connected ? (
        <div>
          <p className="mb-3 text-sm text-fade">
            Connect Spotify to export tonight&apos;s tracklist as a playlist.
          </p>
          <a
            href={`/api/spotify/auth?event=${eventSlug}&hostKey=${encodeURIComponent(hostKey)}`}
            className="inline-block rounded-lg bg-[#1db954] px-4 py-2 text-sm font-semibold text-black hover:opacity-90"
          >
            Connect Spotify
          </a>
        </div>
      ) : (
        <div className="space-y-3">
          {url && (
            <p className="text-sm">
              <a href={url} target="_blank" rel="noopener noreferrer" className="text-signal underline-offset-2 hover:underline">
                Open playlist on Spotify ↗
              </a>
            </p>
          )}
          <Button disabled={busy} onClick={exportPlaylist}>
            {busy ? "Exporting…" : url ? "Re-export playlist" : "Export playlist"}
          </Button>
          {result && (
            <p className="text-sm text-fade">
              Added {result.matchedCount} track{result.matchedCount === 1 ? "" : "s"} to
              &ldquo;{result.playlistName}&rdquo;.
            </p>
          )}
          {result && result.unmatched.length > 0 && (
            <div className="rounded-lg border border-amber/40 bg-sleeve/50 p-3">
              <p className="mb-1 text-xs font-semibold text-amber">
                Couldn&apos;t match {result.unmatched.length} — add these by hand:
              </p>
              <ul className="space-y-0.5 text-xs text-fade">
                {result.unmatched.map((t) => (
                  <li key={t.trackId}>
                    {t.title} — {t.artist}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {error && <p className="text-sm text-red-400">{error}</p>}
        </div>
      )}
    </Card>
  );
}
