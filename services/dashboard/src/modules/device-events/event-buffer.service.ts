import { EventEmitter } from "node:events";
import crypto from "node:crypto";

// Define the shape of the event that will be broadcasted to SSE clients
export interface AppEvent {
  id: string;
  payload: unknown;
  timestamp: string;
}

export interface EventBufferOptions {
  maxSize?: number;
}

export function createEventBufferService({
  maxSize = 50,
}: EventBufferOptions = {}) {
  const buffer: AppEvent[] = [];
  const emitter = new EventEmitter();

  // Prevent memory leak warning messages when many SSE clients subscribe concurrently
  emitter.setMaxListeners(0);

  return {
    /**
     * Pushes a new incoming RabbitMQ message payload into the buffer,
     * trims the oldest entries (head), and triggers an event to all active streams.
     */
    push(payload: unknown): AppEvent {
      const event: AppEvent = {
        id: crypto.randomUUID(),
        payload,
        timestamp: new Date().toISOString(),
      };

      buffer.push(event);

      // Sliding window: trim the head (forget oldest entries)
      if (buffer.length > maxSize) {
        buffer.shift();
      }

      // Emit event instantly to all active Hono SSE subscribers
      emitter.emit("new_event", event);

      return event;
    },

    /**
     * Subscribes an SSE client listener to new incoming events.
     * Returns an unsubscribe cleanup function for when the SSE stream closes.
     */
    subscribe(listener: (event: AppEvent) => void): () => void {
      emitter.on("new_event", listener);
      return () => {
        emitter.off("new_event", listener);
      };
    },

    /**
     * Retrieves a copy of the currently cached historical data.
     * Allows newly connected SSE clients to immediately see the latest timeline history.
     */
    getHistory(): AppEvent[] {
      return [...buffer];
    },

    /**
     * Clears the in-memory event cache.
     */
    clear(): void {
      buffer.length = 0;
    },

    /**
     * Removes all active SSE listeners (helpful during graceful shutdown).
     */
    removeAllListeners(): void {
      emitter.removeAllListeners("new_event");
    },
  };
}

export type EventBufferService = ReturnType<typeof createEventBufferService>;
