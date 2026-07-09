import { describe, expect, it } from "vitest";
import { decideDedupe, DEDUPE_WINDOW_MS } from "@/lib/dedupe";

const NOW = new Date("2026-07-01T22:00:00Z");
const THRESHOLD = 0.6;

function last(title: string, artist: string, msAgo: number) {
  return { title, artist, recognizedAt: new Date(NOW.getTime() - msAgo) };
}

describe("decideDedupe", () => {
  it("inserts a fresh match with no prior track", () => {
    expect(decideDedupe({ title: "Angola", artist: "Cesária Évora" }, null, THRESHOLD, NOW)).toEqual({
      insert: true,
    });
  });

  it("skips the same track recognized again within the window", () => {
    const decision = decideDedupe(
      { title: "Angola", artist: "Cesária Évora" },
      last("Angola", "Cesária Évora", 3 * 60 * 1000),
      THRESHOLD,
      NOW,
    );
    expect(decision).toEqual({ insert: false, reason: "duplicate" });
  });

  it("dedupes case- and punctuation-insensitively, ignoring (Remastered) suffixes", () => {
    const decision = decideDedupe(
      { title: "angola (Remastered 2011)", artist: "CESARIA EVORA" },
      last("Angola", "Cesária Évora", 60 * 1000),
      THRESHOLD,
      NOW,
    );
    expect(decision).toEqual({ insert: false, reason: "duplicate" });
  });

  it("inserts the same track again once outside the 8-minute window", () => {
    const decision = decideDedupe(
      { title: "Angola", artist: "Cesária Évora" },
      last("Angola", "Cesária Évora", DEDUPE_WINDOW_MS + 1000),
      THRESHOLD,
      NOW,
    );
    expect(decision).toEqual({ insert: true });
  });

  it("skips exactly at the window edge (inclusive)", () => {
    const decision = decideDedupe(
      { title: "Angola", artist: "Cesária Évora" },
      last("Angola", "Cesária Évora", DEDUPE_WINDOW_MS),
      THRESHOLD,
      NOW,
    );
    expect(decision).toEqual({ insert: false, reason: "duplicate" });
  });

  it("inserts a different track inside the window", () => {
    const decision = decideDedupe(
      { title: "Sodade", artist: "Cesária Évora" },
      last("Angola", "Cesária Évora", 60 * 1000),
      THRESHOLD,
      NOW,
    );
    expect(decision).toEqual({ insert: true });
  });

  it("skips matches below the confidence threshold", () => {
    const decision = decideDedupe(
      { title: "Angola", artist: "Cesária Évora", confidence: 0.4 },
      null,
      THRESHOLD,
      NOW,
    );
    expect(decision).toEqual({ insert: false, reason: "low_confidence" });
  });

  it("accepts matches at or above the threshold", () => {
    expect(
      decideDedupe({ title: "Angola", artist: "Cesária Évora", confidence: 0.6 }, null, THRESHOLD, NOW),
    ).toEqual({ insert: true });
  });

  it("treats missing confidence as acceptable (provider gives no score)", () => {
    expect(
      decideDedupe({ title: "Angola", artist: "Cesária Évora", confidence: undefined }, null, THRESHOLD, NOW),
    ).toEqual({ insert: true });
  });
});
