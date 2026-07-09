import { describe, expect, it } from "vitest";
import { normalizeTrackKey } from "@/lib/normalize";

describe("normalizeTrackKey", () => {
  it("lowercases and collapses punctuation/whitespace", () => {
    expect(normalizeTrackKey("Hey  Ya!", "OutKast")).toBe(normalizeTrackKey("hey ya", "outkast"));
  });

  it("strips diacritics", () => {
    expect(normalizeTrackKey("Sodade", "Cesária Évora")).toBe(normalizeTrackKey("Sodade", "Cesaria Evora"));
  });

  it("drops bracketed qualifiers like (Remastered) and [Live]", () => {
    expect(normalizeTrackKey("Blue in Green (Remastered 1997)", "Miles Davis")).toBe(
      normalizeTrackKey("Blue in Green", "Miles Davis"),
    );
    expect(normalizeTrackKey("Blue in Green [Live]", "Miles Davis")).toBe(
      normalizeTrackKey("Blue in Green", "Miles Davis"),
    );
  });

  it("keeps genuinely different tracks distinct", () => {
    expect(normalizeTrackKey("So What", "Miles Davis")).not.toBe(
      normalizeTrackKey("Blue in Green", "Miles Davis"),
    );
  });

  it("separates title and artist so they cannot bleed into each other", () => {
    expect(normalizeTrackKey("a b", "c")).not.toBe(normalizeTrackKey("a", "b c"));
  });
});
