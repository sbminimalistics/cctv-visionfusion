import "./instrumentation";
import rmq from "./messaging/rmq.client";
import { closeDb, getDb } from "./db/client";
import { createApiRoutes } from "./routes/api";
import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { DeviceEvent, CompositeEvent } from "../proto/events";
import { cors } from "hono/cors";
import { createRmqMessageController } from "./modules/device-events/rmq-message.controller";
import { logger } from "./logger";
import { config } from "./config";
import { sql } from "kysely";
import { createUsersService } from "./modules/users/users.service";
import { createRequireAuth } from "./middleware/requireAuth";
import { createSessionsService } from "./modules/sessions/sessions.service";
import { createEventBufferService } from "./modules/device-events/event-buffer.service";
import { createSseService } from "./modules/device-events/sse.service";
import { AppServices } from "./types/bootstrap";

logger.info({ position: "app" });

async function bootstrap() {
    // database
    const db = getDb();
    const dbVersion = await sql`select version()`.execute(db);
    logger.info({ "db version": dbVersion });
    
    // services
    const eventBufferService = createEventBufferService({});
    const usersService = createUsersService({ db });
    const sessionsService = createSessionsService({ db, usersService });
    const sseService = createSseService({eventBufferService});
    const services = {
        users: usersService,
        sessions: sessionsService,
        eventBuffer: eventBufferService,
        sse: sseService,
    };
    
    // middleware
    const requireAuth = createRequireAuth({ sessionsService });
    const middleware = {
        requireAuth,
    };
    
    // controllers
    const rmqMessageController = createRmqMessageController({eventBufferService});
    
    const rmqClient = new rmq();
    const opts = {
        protocol: "amqp",
        hostname: config.rmq.host,
        port: config.rmq.port,
        username: config.rmq.user,
        password: config.rmq.pass,
        vhost: config.rmq.vhost,
    };
    await rmqClient.initialize(opts);
    await rmqClient.consumeFromQueue<DeviceEvent>(
        config.rmq.queueDevideEventsTriggered,
        rmqMessageController.handleDeviceEventMessage,
        DeviceEvent,
    );
    await rmqClient.consumeFromQueue<CompositeEvent>(
        config.rmq.queueCompositeEventsTriggered,
        rmqMessageController.handleCompositeEventMessage,
        CompositeEvent,
    );
    
    // api endpoints wiring
    const app = new Hono();

    if (process.env.BFF_API_PREFIX == null) {
        throw new Error("BFF_API_PREFIX not set");
    }
    app.use(process.env.BFF_API_PREFIX + "/*", cors());
    const apiRouter = createApiRoutes({services, middleware});
    app.route(process.env.BFF_API_PREFIX, apiRouter);

    logger.info({
        port: config.port,
        api_prefix: config.apiPrefix,
    });
    const server = serve({ fetch: app.fetch, port: config.port });

    let isShuttingDown = false;

    return async function shutdown(signal: string) {
        // prevent duplicate shutdown runs if both SIGINT and SIGTERM arrive rapidly
        if (isShuttingDown) {
            return;
        }
        isShuttingDown = true;
    
        logger.info({ signal }, "shutdown signal received, cleaning up...");
    
        // safety net: force exit if cleanup hangs past 8s (before Docker's default 10s SIGKILL)
        const forceExitTimer = setTimeout(() => {
            logger.error("Graceful shutdown timed out, forcing exit");
            process.exit(1);
        }, 8000);
        forceExitTimer.unref();
    
        try {
            // stop accepting new incoming HTTP connections
            server.close();
    
            // close all active SSE streams immediately so open connections don't block shutdown
            await sseService.closeAll();
    
            // stop consuming RabbitMQ messages & close AMQP channel/connection
            await rmqClient.close();
    
            // drain and close PostgreSQL connection pool last (so in-flight requests finish)
            await closeDb();
    
            logger.info("All resources closed cleanly. Exiting.");
            process.exit(0);
        } catch (err) {
            logger.error({ err }, "Error during graceful shutdown");
            process.exit(1);
        }
    }
}


// entrypoint: boots the app and binds OS signals
async function main() {
  const shutdown = await bootstrap();

  process.once("SIGTERM", () => void shutdown("SIGTERM"));
  process.once("SIGINT", () => void shutdown("SIGINT"));
}

main().catch((err) => {
  logger.fatal({ err }, "Failed to bootstrap Dashboard BFF");
  process.exit(1);
});