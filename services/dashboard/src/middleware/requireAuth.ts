import { createMiddleware } from "hono/factory";
import { getCookie, deleteCookie } from "hono/cookie";
import { config } from "../config.js";
import type { AppVariables } from "../types/hono.js";
import type { SessionsService } from "../modules/sessions/sessions.service";

export function createRequireAuth({
    sessionsService,
}: {
    sessionsService: SessionsService;
}) {
    return createMiddleware<{ Variables: AppVariables }>(async (c, next) => {
        const rawToken = getCookie(c, config.session.cookieName);

        if (!rawToken) {
            return c.json({ error: "Unauthorized" }, 401);
        }

        // look up active session + user in postgres
        const session = await sessionsService.validate(rawToken);

        if (!session) {
            // clear stale/expired cookie from browser
            deleteCookie(c, config.session.cookieName, { path: "/" });
            return c.json({ error: "Unauthorized" }, 401);
        }

        // attach authenticated user & session info to Hono context
        c.set("user", session.user);
        c.set("sessionIdHash", session.idHash); // Useful if a route (like DELETE /api/sessions/current) needs to revoke it

        await next();
    });
}
