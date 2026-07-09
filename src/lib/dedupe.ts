import { normalizeTrackKey } from "@/lib/normalize";

/** A match is "the same song still playing" if it repeats within this window. */
export const DEDUPE_WINDOW_MS = 8 * 60 * 1000;

export interface DedupeCandidate {
  title: string;
  artist: string;
  confidence?: number;
}

export interface LastTrack {
  title: string;
  artist: string;
  recognizedAt: Date;
}

export type DedupeDecision =
  | { insert: true }
  | { insert: false; reason: "low_confidence" | "duplicate" };

/**
 * PLAN.md §4 step 4: skip when confidence is below the threshold (when the
 * provider supplies one), or when the most recent non-hidden track has the
 * same normalized title+artist within the last 8 minutes.
 */
export function decideDedupe(
  match: DedupeCandidate,
  lastTrack: LastTrack | null,
  threshold: number,
  now: Date = new Date(),
): DedupeDecision {
  if (match.confidence !== undefined && match.confidence < threshold) {
    return { insert: false, reason: "low_confidence" };
  }
  if (
    lastTrack &&
    now.getTime() - lastTrack.recognizedAt.getTime() <= DEDUPE_WINDOW_MS &&
    normalizeTrackKey(match.title, match.artist) ===
      normalizeTrackKey(lastTrack.title, lastTrack.artist)
  ) {
    return { insert: false, reason: "duplicate" };
  }
  return { insert: true };
}
