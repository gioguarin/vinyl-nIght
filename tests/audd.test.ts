import { describe, expect, it } from "vitest";
import { parseAuddResponse } from "@/lib/recognition/audd";
import { parseAcrResponse } from "@/lib/recognition/acrcloud";

describe("parseAuddResponse", () => {
  const fullMatch = {
    status: "success",
    result: {
      artist: "Khruangbin",
      title: "Maria También",
      album: "Con Todo El Mundo",
      spotify: {
        id: "5F0R5AlnPGsm9SEN4pM1TT",
        external_ids: { isrc: "USNLR1700339" },
        album: { images: [{ url: "https://i.scdn.co/image/abc" }] },
      },
      apple_music: { isrc: "USNLR1700339", artwork: { url: "https://is1.mzstatic.com/{w}x{h}bb.jpg" } },
    },
  };

  it("maps a full match with spotify id, ISRC, and artwork", () => {
    const match = parseAuddResponse(fullMatch);
    expect(match).toMatchObject({
      title: "Maria También",
      artist: "Khruangbin",
      album: "Con Todo El Mundo",
      spotifyId: "5F0R5AlnPGsm9SEN4pM1TT",
      isrc: "USNLR1700339",
      artworkUrl: "https://i.scdn.co/image/abc",
      provider: "audd",
    });
    expect(match?.raw).toBe(fullMatch);
  });

  it("falls back to apple music artwork with size substituted", () => {
    const body = {
      status: "success",
      result: {
        artist: "A",
        title: "B",
        apple_music: { artwork: { url: "https://is1.mzstatic.com/{w}x{h}bb.jpg" } },
      },
    };
    expect(parseAuddResponse(body)?.artworkUrl).toBe("https://is1.mzstatic.com/600x600bb.jpg");
  });

  it("returns null on a no-match response", () => {
    expect(parseAuddResponse({ status: "success", result: null })).toBeNull();
  });

  it("returns null when the result lacks title or artist", () => {
    expect(parseAuddResponse({ status: "success", result: { artist: "X" } })).toBeNull();
    expect(parseAuddResponse({ status: "success", result: { title: "Y" } })).toBeNull();
  });

  it("throws on an AudD error payload", () => {
    expect(() =>
      parseAuddResponse({
        status: "error",
        error: { error_code: 901, error_message: "Recognition failed: no api_token" },
      }),
    ).toThrow(/901/);
  });

  it("throws on malformed (non-object) bodies", () => {
    expect(() => parseAuddResponse("<html>gateway timeout</html>")).toThrow();
    expect(() => parseAuddResponse(null)).toThrow();
  });

  it("leaves confidence unset when AudD returns no score", () => {
    expect(parseAuddResponse(fullMatch)?.confidence).toBeUndefined();
  });
});

describe("parseAcrResponse", () => {
  it("maps a match with joined artists and external ids", () => {
    const match = parseAcrResponse({
      status: { code: 0 },
      metadata: {
        music: [
          {
            title: "Nautilus",
            score: 92,
            artists: [{ name: "Bob James" }],
            album: { name: "One" },
            external_ids: { isrc: "USVI27400001" },
            external_metadata: { spotify: { track: { id: "abc123" } } },
          },
        ],
      },
    });
    expect(match).toMatchObject({
      title: "Nautilus",
      artist: "Bob James",
      album: "One",
      isrc: "USVI27400001",
      spotifyId: "abc123",
      confidence: 0.92,
      provider: "acrcloud",
    });
  });

  it("returns null on ACRCloud's no-result code", () => {
    expect(parseAcrResponse({ status: { code: 1001, msg: "No result" } })).toBeNull();
  });

  it("throws on other error codes", () => {
    expect(() => parseAcrResponse({ status: { code: 3001, msg: "invalid key" } })).toThrow(/3001/);
  });
});
