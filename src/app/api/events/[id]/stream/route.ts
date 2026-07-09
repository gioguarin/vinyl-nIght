import { prisma } from "@/lib/db";
import { findEventByIdOrSlug, notFound } from "@/lib/events";
import { subscribe, type LiveMessage } from "@/lib/bus";
import { toPublicTrack } from "@/lib/serialize";

type Params = { params: Promise<{ id: string }> };

export const dynamic = "force-dynamic";

const HEARTBEAT_MS = 25_000;

export async function GET(req: Request, { params }: Params) {
  const { id } = await params;
  const event = await findEventByIdOrSlug(id);
  if (!event) return notFound();

  // Late joiners get current state up front: status, now playing, last 10.
  const recent = await prisma.track.findMany({
    where: { eventId: event.id, hidden: false },
    orderBy: { recognizedAt: "desc" },
    take: 10,
  });
  const hello = {
    type: "hello" as const,
    status: event.status,
    nowPlaying: recent[0] ? toPublicTrack(recent[0]) : null,
    tracks: recent.map(toPublicTrack),
  };

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      let closed = false;
      const write = (payload: object | string, comment = false) => {
        if (closed) return;
        try {
          controller.enqueue(
            encoder.encode(comment ? `: ${payload}\n\n` : `data: ${JSON.stringify(payload)}\n\n`),
          );
        } catch {
          cleanup();
        }
      };

      const unsubscribe = subscribe(event.id, (msg: LiveMessage) => write(msg));
      const heartbeat = setInterval(() => write("ping", true), HEARTBEAT_MS);

      function cleanup() {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // already closed by the runtime
        }
      }

      write(hello);
      req.signal.addEventListener("abort", cleanup);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
