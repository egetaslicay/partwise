import type { NextRequest } from "next/server";
import { bus } from "@/server/events";

export const dynamic = "force-dynamic";

// Server-sent events: every change request status change, straight from
// pg_notify. The browser's EventSource reconnects on its own.
export async function GET(req: NextRequest) {
  const enc = new TextEncoder();
  let cleanup = () => {};
  const stream = new ReadableStream({
    start(controller) {
      const send = (s: string) => controller.enqueue(enc.encode(s));
      send("retry: 3000\n\n");
      const off = bus.subscribe((payload) => send(`event: change\ndata: ${payload}\n\n`));
      const ping = setInterval(() => send(": ping\n\n"), 25000);
      cleanup = () => {
        off();
        clearInterval(ping);
        try {
          controller.close();
        } catch {}
      };
      req.signal.addEventListener("abort", cleanup);
    },
    cancel() {
      cleanup();
    },
  });
  return new Response(stream, {
    headers: { "content-type": "text/event-stream", "cache-control": "no-cache, no-transform", connection: "keep-alive" },
  });
}
