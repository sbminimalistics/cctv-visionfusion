import { Hono } from "hono";
import { createUsersRoutes } from "../modules/users/users.controller";
import { AppBootstrap } from "../types/bootstrap";
import { createSessionsRoutes } from "../modules/sessions/sessions.controller";
import { createSseRoutes } from "../modules/device-events/sse.controller";

const apiRouter = new Hono();

export function createApiRoutes({ services, middleware }: AppBootstrap): Hono {
    const usersRoutes = createUsersRoutes({
        usersService: services.users,
        sessionsService: services.sessions,
        requireAuth: middleware.requireAuth,
    });
    const sessionsRoutes = createSessionsRoutes({
        sessionsService: services.sessions,
        requireAuth: middleware.requireAuth,
    });
    const sseRoutes = createSseRoutes({
        requireAuth: middleware.requireAuth,
        sseService: services.sse,
    });
    apiRouter.route("/sse", sseRoutes);
    apiRouter.route("/users", usersRoutes);
    apiRouter.route("/sessions", sessionsRoutes);

    return apiRouter;
}
