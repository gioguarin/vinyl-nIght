import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Route-handler tests with a mocked Prisma client — no database or
 * external APIs are touched (qa-tester rule 3).
 */

const prismaMock = vi.hoisted(() => ({
  event: { findFirst: vi.fn(), findUnique: vi.fn(), update: vi.fn(), findMany: vi.fn() },
  track: { findMany: vi.fn(), findFirst: vi.fn(), findUnique: vi.fn(), update: vi.fn(), create: vi.fn() },
  rsvp: { create: vi.fn(), count: vi.fn() },
  recognitionSample: { create: vi.fn() },
  spotifyToken: { findUnique: vi.fn() },
}));

vi.mock("@/lib/db", () => ({ prisma: prismaMock }));

import { POST as recognizePost } from "@/app/api/events/[id]/recognize/route";
import { POST as rsvpPost } from "@/app/api/events/[id]/rsvp/route";
import { GET as tracksGet } from "@/app/api/events/[id]/tracks/route";
import { PATCH as trackPatch } from "@/app/api/tracks/[id]/route";

const EVENT = {
  id: "ev1",
  slug: "test-night",
  title: "Test Night",
  status: "live",
  hostKey: "the-host-key",
  endsAt: null,
  playlistUrl: null,
  artists: [],
  _count: { rsvps: 0 },
};

const params = { params: Promise.resolve({ id: "ev1" }) };

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.event.findFirst.mockResolvedValue(EVENT);
});

describe("POST /api/events/[id]/recognize auth", () => {
  it("returns 401 without a hostKey", async () => {
    const res = await recognizePost(new Request("http://x/api", { method: "POST" }), params);
    expect(res.status).toBe(401);
  });

  it("returns 401 with a wrong hostKey", async () => {
    const req = new Request("http://x/api", { method: "POST", headers: { "x-host-key": "wrong-key-!!" } });
    const res = await recognizePost(req, params);
    expect(res.status).toBe(401);
  });

  it("returns 400 with a valid key but no audio file", async () => {
    const form = new FormData();
    form.append("other", "1");
    const req = new Request("http://x/api", {
      method: "POST",
      headers: { "x-host-key": "the-host-key" },
      body: form,
    });
    const res = await recognizePost(req, params);
    expect(res.status).toBe(400);
  });

  it("returns 404 for an unknown event", async () => {
    prismaMock.event.findFirst.mockResolvedValue(null);
    const res = await recognizePost(new Request("http://x/api", { method: "POST" }), params);
    expect(res.status).toBe(404);
  });
});

describe("POST /api/events/[id]/rsvp", () => {
  it("creates an RSVP and returns the count", async () => {
    prismaMock.rsvp.create.mockResolvedValue({});
    prismaMock.rsvp.count.mockResolvedValue(4);
    const req = new Request("http://x/api", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Gio" }),
    });
    const res = await rsvpPost(req, params);
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ ok: true, rsvpCount: 4 });
    expect(prismaMock.rsvp.create).toHaveBeenCalledWith({
      data: { eventId: "ev1", name: "Gio" },
    });
  });

  it("rejects a blank name", async () => {
    const req = new Request("http://x/api", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "   " }),
    });
    expect((await rsvpPost(req, params)).status).toBe(400);
  });

  it("rejects RSVPs to ended events", async () => {
    prismaMock.event.findFirst.mockResolvedValue({ ...EVENT, status: "ended" });
    const req = new Request("http://x/api", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Gio" }),
    });
    expect((await rsvpPost(req, params)).status).toBe(400);
  });
});

describe("GET /api/events/[id]/tracks", () => {
  const visible = { where: { eventId: "ev1", hidden: false }, orderBy: { recognizedAt: "asc" } };

  it("lists only visible tracks for the public", async () => {
    prismaMock.track.findMany.mockResolvedValue([]);
    const res = await tracksGet(new Request("http://x/api"), params);
    expect(res.status).toBe(200);
    expect(prismaMock.track.findMany).toHaveBeenCalledWith(visible);
  });

  it("ignores includeHidden without a valid hostKey", async () => {
    prismaMock.track.findMany.mockResolvedValue([]);
    await tracksGet(new Request("http://x/api?includeHidden=1"), params);
    expect(prismaMock.track.findMany).toHaveBeenCalledWith(visible);
  });

  it("includes hidden tracks for the host", async () => {
    prismaMock.track.findMany.mockResolvedValue([]);
    const req = new Request("http://x/api?includeHidden=1", {
      headers: { "x-host-key": "the-host-key" },
    });
    await tracksGet(req, params);
    expect(prismaMock.track.findMany).toHaveBeenCalledWith({
      where: { eventId: "ev1" },
      orderBy: { recognizedAt: "asc" },
    });
  });
});

describe("PATCH /api/tracks/[id] hide/unhide", () => {
  const TRACK = {
    id: "tr1",
    eventId: "ev1",
    title: "Nautilus",
    artist: "Bob James",
    album: null,
    artworkUrl: null,
    provider: "audd",
    recognizedAt: new Date(),
    hidden: false,
    event: EVENT,
  };
  const trackParams = { params: Promise.resolve({ id: "tr1" }) };

  it("requires the hostKey of the parent event", async () => {
    prismaMock.track.findUnique.mockResolvedValue(TRACK);
    const req = new Request("http://x/api", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ hidden: true }),
    });
    expect((await trackPatch(req, trackParams)).status).toBe(401);
  });

  it("hides a track for the host", async () => {
    prismaMock.track.findUnique.mockResolvedValue(TRACK);
    prismaMock.track.update.mockResolvedValue({ ...TRACK, hidden: true });
    const req = new Request("http://x/api", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "x-host-key": "the-host-key" },
      body: JSON.stringify({ hidden: true }),
    });
    const res = await trackPatch(req, trackParams);
    expect(res.status).toBe(200);
    expect((await res.json()).track.hidden).toBe(true);
    expect(prismaMock.track.update).toHaveBeenCalledWith({
      where: { id: "tr1" },
      data: { hidden: true },
    });
  });

  it("rejects non-boolean hidden values", async () => {
    prismaMock.track.findUnique.mockResolvedValue(TRACK);
    const req = new Request("http://x/api", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "x-host-key": "the-host-key" },
      body: JSON.stringify({ hidden: "yes" }),
    });
    expect((await trackPatch(req, trackParams)).status).toBe(400);
  });
});
