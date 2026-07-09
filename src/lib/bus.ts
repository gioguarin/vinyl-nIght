import type { PublicTrack } from "@/lib/types";

/** Messages broadcast to live-feed subscribers of one event. */
export type LiveMessage =
  | { type: "track"; track: PublicTrack }
  | { type: "track_updated"; track: PublicTrack }
  | { type: "status"; status: string };

type Listener = (msg: LiveMessage) => void;

/**
 * In-memory pub/sub keyed by eventId — fine for a single-instance deploy
 * (PLAN.md §4). Kept on globalThis so dev-mode HMR doesn't drop subscribers.
 */
const globalForBus = globalThis as unknown as { vnBus?: Map<string, Set<Listener>> };
const channels = (globalForBus.vnBus ??= new Map());

export function subscribe(eventId: string, listener: Listener): () => void {
  let set = channels.get(eventId);
  if (!set) {
    set = new Set();
    channels.set(eventId, set);
  }
  set.add(listener);
  return () => {
    set.delete(listener);
    if (set.size === 0) channels.delete(eventId);
  };
}

export function publish(eventId: string, msg: LiveMessage): void {
  const set = channels.get(eventId);
  if (!set) return;
  for (const listener of set) {
    try {
      listener(msg);
    } catch {
      // One bad subscriber must not break the fan-out.
    }
  }
}
