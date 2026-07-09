import type { Event } from "@prisma/client";
import { timingSafeEqual } from "crypto";

/**
 * Extract the hostKey from a request: `x-host-key` header first,
 * then `?hostKey=` query param (documented v1 tradeoff — see PLAN.md §5).
 */
export function getHostKey(req: Request): string | null {
  const header = req.headers.get("x-host-key");
  if (header) return header;
  const url = new URL(req.url);
  return url.searchParams.get("hostKey");
}

/** Constant-time comparison of the presented key against the event's hostKey. */
export function isHost(req: Request, event: Pick<Event, "hostKey">): boolean {
  const presented = getHostKey(req);
  if (!presented) return false;
  const a = Buffer.from(presented);
  const b = Buffer.from(event.hostKey);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function unauthorized() {
  return Response.json(
    { error: "unauthorized", message: "Valid hostKey required" },
    { status: 401 },
  );
}
