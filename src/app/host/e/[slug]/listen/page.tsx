"use client";

import { Suspense, use, useCallback, useEffect, useRef, useState } from "react";
import type { PublicTrack } from "@/lib/types";
import { useHostKey } from "@/lib/useHostKey";
import { Button, Card } from "@/components/ui";
import { timeAgo } from "@/lib/format";

type Props = { params: Promise<{ slug: string }> };

export default function ListenerPage({ params }: Props) {
  const { slug } = use(params);
  return (
    <Suspense>
      <Listener slug={slug} />
    </Suspense>
  );
}

const SAMPLE_EVERY_MS = 60_000;
const CLIP_LENGTH_MS = 12_000;
const ERRORS_BEFORE_BACKOFF = 3;

interface LogEntry {
  at: string;
  kind: "match" | "nomatch" | "skip" | "error" | "info";
  text: string;
}

interface RecognitionStatus {
  provider: string;
  configured: boolean;
  message?: string;
}

function Listener({ slug }: { slug: string }) {
  const hostKey = useHostKey(slug);
  const [running, setRunning] = useState(false);
  const [level, setLevel] = useState(0);
  const [samples, setSamples] = useState(0);
  const [matches, setMatches] = useState(0);
  const [lastTrack, setLastTrack] = useState<PublicTrack | null>(null);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [recording, setRecording] = useState(false);
  const [recStatus, setRecStatus] = useState<RecognitionStatus | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number>(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const consecutiveErrorsRef = useRef(0);
  const skipNextCycleRef = useRef(false);
  const runningRef = useRef(false);

  const addLog = useCallback((kind: LogEntry["kind"], text: string) => {
    setLog((prev) => [
      { at: new Date().toLocaleTimeString(), kind, text },
      ...prev.slice(0, 99),
    ]);
  }, []);

  const acquireWakeLock = useCallback(async () => {
    try {
      if ("wakeLock" in navigator) {
        wakeLockRef.current = await navigator.wakeLock.request("screen");
        addLog("info", "Screen wake lock acquired");
      } else {
        addLog("info", "Wake lock unsupported — keep the screen on manually");
      }
    } catch {
      addLog("info", "Wake lock unavailable — keep the screen on manually");
    }
  }, [addLog]);

  // Check whether the recognition provider is configured server-side.
  useEffect(() => {
    let cancelled = false;
    fetch("/api/recognition/status")
      .then((res) => res.json())
      .then((data: RecognitionStatus) => {
        if (!cancelled) setRecStatus(data);
      })
      .catch(() => {
        if (!cancelled) setRecStatus(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Re-acquire the wake lock when the tab becomes visible again.
  useEffect(() => {
    function onVisibility() {
      if (document.visibilityState === "visible" && runningRef.current) {
        void acquireWakeLock();
      }
    }
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [acquireWakeLock]);

  const captureAndRecognize = useCallback(async () => {
    const stream = streamRef.current;
    if (!stream || !hostKey) return;

    if (skipNextCycleRef.current) {
      skipNextCycleRef.current = false;
      addLog("info", "Backing off — skipping this cycle after repeated errors");
      return;
    }

    const mimeType = pickMimeType();
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    } catch {
      addLog("error", "MediaRecorder failed to start");
      return;
    }

    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };

    const blob = await new Promise<Blob>((resolve) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType || "audio/webm" }));
      recorder.start();
      setRecording(true);
      setTimeout(() => {
        if (recorder.state !== "inactive") recorder.stop();
        setRecording(false);
      }, CLIP_LENGTH_MS);
    });

    if (!runningRef.current) return; // stopped mid-clip
    setSamples((n) => n + 1);

    try {
      const form = new FormData();
      form.append("audio", blob, "sample.webm");
      const res = await fetch(`/api/events/${slug}/recognize`, {
        method: "POST",
        headers: { "x-host-key": hostKey },
        body: form,
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message ?? `HTTP ${res.status}`);
      }
      consecutiveErrorsRef.current = 0;

      if (data.matched && data.inserted) {
        setMatches((n) => n + 1);
        setLastTrack(data.track);
        addLog("match", `${data.track.title} — ${data.track.artist}`);
      } else if (data.matched && !data.inserted) {
        addLog(
          "skip",
          data.reason === "duplicate"
            ? `Still playing: ${data.match.title}`
            : `Low confidence: ${data.match.title}`,
        );
      } else {
        addLog("nomatch", "No match (between songs, or too noisy)");
      }
    } catch (err) {
      consecutiveErrorsRef.current += 1;
      addLog("error", err instanceof Error ? err.message : "Upload failed");
      if (consecutiveErrorsRef.current >= ERRORS_BEFORE_BACKOFF) {
        skipNextCycleRef.current = true;
        consecutiveErrorsRef.current = 0;
      }
    }
  }, [slug, hostKey, addLog]);

  const start = useCallback(async () => {
    if (!hostKey) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      // Level meter so the host can position the phone near the speaker.
      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      const buf = new Uint8Array(analyser.fftSize);
      const tick = () => {
        analyser.getByteTimeDomainData(buf);
        let sum = 0;
        for (const v of buf) {
          const centered = (v - 128) / 128;
          sum += centered * centered;
        }
        setLevel(Math.min(1, Math.sqrt(sum / buf.length) * 3));
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();

      runningRef.current = true;
      setRunning(true);
      await acquireWakeLock();
      addLog("info", "Listening — sampling 12s every 60s");

      void captureAndRecognize(); // first sample immediately
      intervalRef.current = setInterval(() => void captureAndRecognize(), SAMPLE_EVERY_MS);
    } catch {
      addLog("error", "Microphone access denied — allow the mic and try again");
    }
  }, [hostKey, acquireWakeLock, addLog, captureAndRecognize]);

  const stop = useCallback(() => {
    runningRef.current = false;
    setRunning(false);
    setRecording(false);
    if (intervalRef.current) clearInterval(intervalRef.current);
    intervalRef.current = null;
    cancelAnimationFrame(rafRef.current);
    setLevel(0);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    void audioCtxRef.current?.close();
    audioCtxRef.current = null;
    void wakeLockRef.current?.release();
    wakeLockRef.current = null;
    addLog("info", "Stopped");
  }, [addLog]);

  useEffect(() => stop, []); // eslint-disable-line react-hooks/exhaustive-deps -- cleanup on unmount only

  if (hostKey === null) {
    return (
      <Card className="mx-auto max-w-md text-center">
        <h1 className="text-lg font-semibold">Host access required</h1>
        <p className="mt-2 text-sm text-fade">Open the listener from your host console link.</p>
      </Card>
    );
  }

  return (
    <div className="mx-auto max-w-md space-y-5">
      <header className="text-center">
        <p className="text-xs uppercase tracking-widest text-fade">Listener</p>
        <h1 className="text-xl font-bold">Put me near the speakers 🔊</h1>
      </header>

      {recStatus && (
        <div
          className={`rounded-lg border px-3 py-2 text-center text-sm ${
            recStatus.configured
              ? "border-signal/40 bg-signal/10 text-signal"
              : "border-red-400/40 bg-red-950/30 text-red-300"
          }`}
        >
          {recStatus.configured
            ? `Recognition ready — ${recStatus.provider} configured ✓`
            : `Recognition not configured ✗ ${recStatus.message ?? ""}`}
        </div>
      )}

      <div className="flex justify-center">
        <button
          onClick={running ? stop : start}
          className={`flex h-36 w-36 items-center justify-center rounded-full border-4 text-lg font-bold transition-colors ${
            running
              ? "border-red-400/70 bg-red-950/40 text-red-300"
              : "border-amber bg-groove text-amber hover:bg-sleeve"
          }`}
        >
          {running ? "Stop" : "Start"}
        </button>
      </div>

      {/* Mic level meter */}
      <div>
        <div className="mb-1 flex justify-between text-xs text-fade">
          <span>Mic level</span>
          <span>
            {recording ? "● recording clip" : running ? "monitoring" : "off"}
          </span>
        </div>
        <div className="h-3 overflow-hidden rounded-full bg-sleeve">
          <div
            className={`h-full transition-[width] duration-100 ${recording ? "bg-red-400" : "bg-amber"}`}
            style={{ width: `${Math.round(level * 100)}%` }}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 text-center">
        <Card>
          <div className="text-2xl font-bold">{samples}</div>
          <div className="text-xs text-fade">samples sent</div>
        </Card>
        <Card>
          <div className="text-2xl font-bold text-amber">{matches}</div>
          <div className="text-xs text-fade">tracks recognized</div>
        </Card>
      </div>

      {lastTrack && (
        <Card className="flex items-center gap-3">
          {lastTrack.artworkUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={lastTrack.artworkUrl} alt="" className="h-14 w-14 rounded-md object-cover" />
          ) : (
            <div className="h-14 w-14 rounded-md bg-sleeve" />
          )}
          <div className="min-w-0">
            <div className="truncate font-semibold">{lastTrack.title}</div>
            <div className="truncate text-sm text-fade">{lastTrack.artist}</div>
            <div className="text-xs text-fade/70">{timeAgo(lastTrack.recognizedAt)}</div>
          </div>
        </Card>
      )}

      <Card>
        <div className="mb-2 text-xs font-semibold uppercase tracking-widest text-fade">Log</div>
        {log.length === 0 ? (
          <p className="text-sm text-fade">Nothing yet — hit start when the music does.</p>
        ) : (
          <ul className="max-h-64 space-y-1 overflow-y-auto font-mono text-xs">
            {log.map((entry, i) => (
              <li key={i} className="flex gap-2">
                <span className="shrink-0 text-fade/60">{entry.at}</span>
                <span className={logColor(entry.kind)}>{entry.text}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function logColor(kind: LogEntry["kind"]): string {
  switch (kind) {
    case "match":
      return "text-signal";
    case "error":
      return "text-red-400";
    case "skip":
      return "text-amber";
    case "nomatch":
      return "text-fade";
    default:
      return "text-cream/80";
  }
}

function pickMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "";
  for (const t of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"]) {
    if (MediaRecorder.isTypeSupported(t)) return t;
  }
  return "";
}
