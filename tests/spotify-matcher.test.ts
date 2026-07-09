import { describe, expect, it, vi } from "vitest";
import { matchTrackToSpotify } from "@/lib/spotify/matcher";

const base = { id: "t1", title: "Nautilus", artist: "Bob James", spotifyId: null, isrc: null };

describe("matchTrackToSpotify fallback chain", () => {
  it("uses the direct spotifyId without searching", async () => {
    const search = vi.fn();
    const result = await matchTrackToSpotify({ ...base, spotifyId: "abc" }, search);
    expect(result).toEqual({ trackId: "t1", uri: "spotify:track:abc", via: "spotifyId" });
    expect(search).not.toHaveBeenCalled();
  });

  it("falls back to ISRC search when there is no spotifyId", async () => {
    const search = vi.fn(async (q: string) => (q === "isrc:USVI27400001" ? "viaIsrc" : null));
    const result = await matchTrackToSpotify({ ...base, isrc: "USVI27400001" }, search);
    expect(result).toEqual({ trackId: "t1", uri: "spotify:track:viaIsrc", via: "isrc" });
    expect(search).toHaveBeenCalledTimes(1);
  });

  it("falls back to title/artist search when ISRC finds nothing", async () => {
    const search = vi
      .fn()
      .mockResolvedValueOnce(null) // isrc query
      .mockResolvedValueOnce("viaSearch"); // title/artist query
    const result = await matchTrackToSpotify({ ...base, isrc: "USVI27400001" }, search);
    expect(result).toEqual({ trackId: "t1", uri: "spotify:track:viaSearch", via: "search" });
    expect(search).toHaveBeenNthCalledWith(2, "track:Nautilus artist:Bob James");
  });

  it("returns null (never guesses) when nothing matches", async () => {
    const search = vi.fn().mockResolvedValue(null);
    expect(await matchTrackToSpotify(base, search)).toBeNull();
  });

  it("sanitizes quotes and colons out of field-filter queries", async () => {
    const search = vi.fn().mockResolvedValue(null);
    await matchTrackToSpotify(
      { ...base, title: `Theme: "Vinyl"`, artist: "D'Angelo" },
      search,
    );
    expect(search).toHaveBeenCalledWith("track:Theme Vinyl artist:D Angelo");
  });
});
