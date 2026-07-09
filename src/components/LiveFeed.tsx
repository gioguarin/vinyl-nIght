"use client";

import { useEffect, useRef, useState } from "react";
import type { PublicTrack } from "@/lib/types";
import { timeAgo } from "@/lib/format";

const POLL_INTERVAL_MS = 20_000;
const SSE_ERRORS_BEFORE_FALLBACK = 3;

interface HelloMessage {
  type: "hello";
  status: string;
  nowPlaying: PublicTrack | null;
  tracks: PublicTrack[];
}
type StreamMessage =
  | HelloMessage
  | { type: "track"; track: PublicTrack }
  | { type: "track_updated"; track: PublicTrack }
  | { type: "status"; status: string };

/**
 * Live tracklist: SSE with automatic reconnect, falling back to 20s polling
 * of /tracks when the stream keeps failing (PLAN.md §4).
 */
export function LiveFeed({
  eventId,
  projector = false,
}: {
  eventId: string;
  projector?: boolean;
}) {
  // Newest first.
  const [tracks, setTracks] = useState<PublicTrack[]>([]);
  const [mode, setMode] = useState<"connecting" | "sse" | "poll">("connecting");
  const [, forceTick] = useState(0);
  const statusRef = useRef<string>("live");

  // Re-render every 30s so "recognized Xm ago" stays fresh.
  useEffect(() => {
    const t = setInterval(() => forceTick((n) => n + 1), 30_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    let es: EventSource | null = null;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let errorCount = 0;
    let disposed = false;

    function applyMessage(msg: StreamMessage) {
      if (msg.type === "hello") {
        setTracks(msg.tracks);
        statusRef.current = msg.status;
      } else if (msg.type === "track") {
        setTracks((prev) => [msg.track, ...prev.filter((t) => t.id !== msg.track.id)]);
      } else if (msg.type === "track_updated") {
        setTracks((prev) => {
          const rest = prev.filter((t) => t.id !== msg.track.id);
          return msg.track.hidden ? rest : insertByTime(rest, msg.track);
        });
      } else if (msg.type === "status") {
        if (msg.status !== statusRef.current) {
          statusRef.current = msg.status;
          // Status flips change the whole page shape (live → recap); reload.
          window.location.reload();
        }
      }
    }

    async function pollOnce() {
      try {
        const res = await fetch(`/api/events/${eventId}/tracks`);
        if (!res.ok) return;
        const data = await res.json();
        if (disposed) return;
        setTracks([...data.tracks].reverse()); // endpoint is oldest-first
        if (data.status !== statusRef.current) {
          statusRef.current = data.status;
          window.location.reload();
        }
      } catch {
        // network hiccup — next poll will retry
      }
    }

    function startPolling() {
      if (pollTimer) return;
      setMode("poll");
      es?.close();
      es = null;
      void pollOnce();
      pollTimer = setInterval(() => void pollOnce(), POLL_INTERVAL_MS);
    }

    function connect() {
      es = new EventSource(`/api/events/${eventId}/stream`);
      es.onopen = () => {
        errorCount = 0;
        setMode("sse");
      };
      es.onmessage = (e) => {
        try {
          applyMessage(JSON.parse(e.data));
        } catch {
          // ignore malformed frames
        }
      };
      es.onerror = () => {
        errorCount += 1;
        // EventSource retries on its own; bail to polling when it keeps dying.
        if (errorCount >= SSE_ERRORS_BEFORE_FALLBACK || es?.readyState === EventSource.CLOSED) {
          startPolling();
        }
      };
    }

    // On serverless hosts (Vercel), function timeouts keep killing SSE
    // streams — go straight to polling there (PLAN.md §5).
    const forcePolling =
      process.env.NEXT_PUBLIC_FORCE_POLLING === "1" ||
      (typeof window !== "undefined" && window.location.hostname.endsWith(".vercel.app"));

    if (!forcePolling && typeof EventSource !== "undefined") {
      connect();
    } else {
      startPolling();
    }

    return () => {
      disposed = true;
      es?.close();
      if (pollTimer) clearInterval(pollTimer);
    };
  }, [eventId]);

  const [nowPlaying, ...history] = tracks;

  return (
    <div className={projector ? "space-y-8" : "space-y-6"}>
      <NowPlayingCard track={nowPlaying ?? null} projector={projector} />

      {history.length > 0 && (
        <section>
          <h3
            className={`mb-3 font-semibold uppercase tracking-widest text-fade ${projector ? "text-base" : "text-xs"}`}
          >
            Earlier tonight
          </h3>
          <ul className={projector ? "space-y-3" : "space-y-2"}>
            {history.map((t) => (
              <li
                key={t.id}
                className={`flex items-center gap-3 rounded-lg border border-seam bg-groove ${projector ? "p-4" : "p-3"}`}
              >
                <Artwork track={t} className={projector ? "h-14 w-14" : "h-10 w-10"} />
                <div className="min-w-0 flex-1">
                  <div className={`truncate font-medium ${projector ? "text-xl" : "text-sm"}`}>{t.title}</div>
                  <div className={`truncate text-fade ${projector ? "text-base" : "text-xs"}`}>{t.artist}</div>
                </div>
                <span className={`shrink-0 text-fade/70 ${projector ? "text-sm" : "text-xs"}`}>
                  {timeAgo(t.recognizedAt)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="text-center text-[10px] uppercase tracking-widest text-fade/50">
        {mode === "sse" ? "live" : mode === "poll" ? "updating every 20s" : "connecting…"}
      </p>
    </div>
  );
}

function NowPlayingCard({ track, projector }: { track: PublicTrack | null; projector: boolean }) {
  return (
    <div
      className={`rounded-2xl border border-amber/40 bg-gradient-to-b from-sleeve to-groove shadow-[0_0_80px_-30px_var(--color-ember)] ${projector ? "p-8" : "p-5"}`}
    >
      <div className="mb-3 flex items-center gap-2">
        <span className="h-2 w-2 rounded-full bg-signal animate-live" />
        <span className={`font-semibold uppercase tracking-widest text-fade ${projector ? "text-sm" : "text-[10px]"}`}>
          Now playing
        </span>
      </div>
      {track ? (
        <div className={`flex items-center ${projector ? "gap-6" : "gap-4"}`}>
          <Artwork track={track} className={projector ? "h-40 w-40" : "h-20 w-20"} />
          <div className="min-w-0">
            <div className={`font-bold leading-tight ${projector ? "text-4xl" : "text-xl"}`}>{track.title}</div>
            <div className={`mt-1 text-fade ${projector ? "text-2xl" : "text-base"}`}>{track.artist}</div>
            {track.album && (
              <div className={`mt-1 text-fade/70 ${projector ? "text-lg" : "text-xs"}`}>{track.album}</div>
            )}
            <div className={`mt-2 text-fade/60 ${projector ? "text-base" : "text-xs"}`}>
              recognized {timeAgo(track.recognizedAt)}
            </div>
          </div>
        </div>
      ) : (
        <p className={`text-fade ${projector ? "text-2xl" : "text-sm"}`}>
          Listening for the first record…
        </p>
      )}
    </div>
  );
}

function Artwork({ track, className }: { track: PublicTrack; className: string }) {
  if (track.artworkUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={track.artworkUrl} alt="" className={`shrink-0 rounded-lg object-cover ${className}`} />
    );
  }
  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-lg bg-wax ${className}`}
      aria-hidden
    >
      <div className="h-1/2 w-1/2 rounded-full border-2 border-seam bg-groove shadow-[inset_0_0_0_2px_var(--color-wax)]" />
    </div>
  );
}

function insertByTime(list: PublicTrack[], track: PublicTrack): PublicTrack[] {
  const next = [...list, track];
  next.sort((a, b) => new Date(b.recognizedAt).getTime() - new Date(a.recognizedAt).getTime());
  return next;
}
