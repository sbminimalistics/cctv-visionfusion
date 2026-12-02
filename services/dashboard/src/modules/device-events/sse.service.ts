import type { SSEStreamingApi } from "hono/streaming";
import type { Logger } from "pino";
import type {
  AppEvent,
  EventBufferService,
} from "./event-buffer.service.js";

export function createSseService({
  eventBufferService,
}: {
  eventBufferService: EventBufferService;
}) {
  const activeStreams = new Set<SSEStreamingApi>();

  function formatSSEMessage(event: AppEvent) {
    return {
      data: JSON.stringify(event.payload),
      event: "message_log",
      id: event.id,
    };
  }

  return {
    /**
     * Registers a connected SSE client stream, replays history,
     * subscribes to live events, and runs the keep-alive heartbeat loop.
     */
    async connectClient(
      stream: SSEStreamingApi,
      context: { userId: string; log?: Logger }
    ) {
      activeStreams.add(stream);
      let isAborted = false;

      // replay buffered history immediately on connect
      const history = eventBufferService.getHistory();
      for (const oldEvent of history) {
        await stream.writeSSE(formatSSEMessage(oldEvent));
      }

      // subscribe this client's stream to live incoming events
      const unsubscribe = eventBufferService.subscribe((event: AppEvent) => {
        void stream.writeSSE(formatSSEMessage(event));
      });

      stream.onAbort(() => {
        isAborted = true;
        unsubscribe();
        activeStreams.delete(stream);
        context.log?.debug({ userId: context.userId }, "SSE client disconnected");
      });

      // keep connection alive with 30s heartbeat until client disconnects or server shuts down
      while (!isAborted && !stream.aborted) {
        await stream.write(": heartbeat\n\n");
        await stream.sleep(30_000);
      }
    },

    /**
     * returns count of currently connected clients (handy for metrics/health checks)
     */
    getActiveClientCount(): number {
      return activeStreams.size;
    },

    /**
     * force-closes all active SSE streams during SIGTERM/SIGINT graceful shutdown
     */
    async closeAll() {
      eventBufferService.removeAllListeners();
      for (const stream of activeStreams) {
        await stream.close().catch(() => {});
      }
      activeStreams.clear();
    },
  };
}

export type SseService = ReturnType<typeof createSseService>;
