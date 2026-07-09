import { describe, expect, it } from "vitest";
import { getHostKey, isHost } from "@/lib/auth";

const event = { hostKey: "secret-key-123" };

describe("getHostKey", () => {
  it("reads the x-host-key header first", () => {
    const req = new Request("http://x/api?hostKey=fromquery", {
      headers: { "x-host-key": "fromheader" },
    });
    expect(getHostKey(req)).toBe("fromheader");
  });

  it("falls back to the ?hostKey= query param", () => {
    expect(getHostKey(new Request("http://x/api?hostKey=fromquery"))).toBe("fromquery");
  });

  it("returns null when absent", () => {
    expect(getHostKey(new Request("http://x/api"))).toBeNull();
  });
});

describe("isHost", () => {
  it("accepts the correct key", () => {
    const req = new Request("http://x/api", { headers: { "x-host-key": "secret-key-123" } });
    expect(isHost(req, event)).toBe(true);
  });

  it("rejects a wrong key of the same length", () => {
    const req = new Request("http://x/api", { headers: { "x-host-key": "secret-key-124" } });
    expect(isHost(req, event)).toBe(false);
  });

  it("rejects a key of different length without throwing", () => {
    const req = new Request("http://x/api", { headers: { "x-host-key": "short" } });
    expect(isHost(req, event)).toBe(false);
  });

  it("rejects when no key is presented", () => {
    expect(isHost(new Request("http://x/api"), event)).toBe(false);
  });
});
