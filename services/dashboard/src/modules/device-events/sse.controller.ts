import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import type { AppVariables } from "../../types/hono.js";
import type { SseService } from "./sse.service.js";

export interface SseControllerDeps {
  sseService: SseService;
  requireAuth: ReturnType<
    typeof import("../../middleware/requireAuth.js").createRequireAuth
  >;
}

export function createSseRoutes({
  sseService,
  requireAuth,
}: SseControllerDeps) {
  const sse = new Hono<{ Variables: AppVariables }>();

  // authenticated real-time event stream
  sse.get("/", requireAuth, (c) => {
    c.header("Cache-Control", "no-cache");
    c.header("Connection", "keep-alive");
    c.header("X-Accel-Buffering", "no"); // disables Nginx proxy buffering

    const user = c.get("user");
    const log = c.get("log");

    return streamSSE(c, async (stream) => {
      await sseService.connectClient(stream, { userId: user.id, log });
    });
  });

  return sse;
}
