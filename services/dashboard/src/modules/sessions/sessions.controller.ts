import { Hono } from "hono";
import { setCookie, deleteCookie } from "hono/cookie";
import { z } from "zod";
import { config } from "../../config";
import type { AppVariables } from "../../types/hono";
import {
    TooManyLoginAttemptsError,
    type SessionsService,
} from "./sessions.service";

const loginSchema = z.object({
    // accepts either email or username
    identifier: z.string().trim().min(1).max(255),
    password: z.string().min(1).max(128),
});

export interface SessionsControllerDeps {
    sessionsService: SessionsService;
    requireAuth: ReturnType<
        typeof import("../../middleware/requireAuth").createRequireAuth
    >;
}

export function createSessionsRoutes({
    sessionsService,
    requireAuth,
}: SessionsControllerDeps) {
    const sessions = new Hono<{ Variables: AppVariables }>();

    // POST /api/sessions — login (Create a new session)
    sessions.post("/", async (c) => {
        const rawBody = await c.req.json().catch(() => null);
        const parsed = loginSchema.safeParse(rawBody);

        if (!parsed.success) {
            return c.json(
                {
                    error: "validation failed",
                    details: z.treeifyError(parsed.error).errors,
                },
                400,
            );
        }

        const ipAddress =
            c.req.header("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
        const userAgent = c.req.header("user-agent") || null;

        try {
            const result = await sessionsService.login({
                identifier: parsed.data.identifier,
                password: parsed.data.password,
                ipAddress,
                userAgent,
            });

            if (!result) {
                c.get("log")?.warn(
                    {
                        event: "auth.login.failed",
                        identifier: parsed.data.identifier,
                        ip: ipAddress,
                    },
                    "Invalid login credentials",
                );
                return c.json({ error: "Invalid credentials" }, 401);
            }

            // Set HttpOnly session cookie
            setCookie(c, config.session.cookieName, result.rawToken, {
                httpOnly: true,
                secure: config.isProduction,
                sameSite: "Lax",
                expires: result.expiresAt,
                path: "/",
            });

            c.get("log")?.info(
                {
                    event: "auth.login.success",
                    userId: result.user.id,
                    ip: ipAddress,
                },
                "User logged in",
            );

            return c.json({ user: result.user }, 201);
        } catch (err) {
            if (err instanceof TooManyLoginAttemptsError) {
                c.get("log")?.warn(
                    {
                        event: "auth.login.rate_limited",
                        identifier: parsed.data.identifier,
                        ip: ipAddress,
                        retryAfterSec: err.retryAfterSeconds,
                    },
                    "Login rate limit exceeded",
                );

                c.header("Retry-After", String(err.retryAfterSeconds));
                return c.json(
                    {
                        error: "Too many login attempts. Please try again later.",
                        retryAfterSeconds: err.retryAfterSeconds,
                    },
                    429,
                );
            }
            throw err;
        }
    });

    // GET /api/sessions/current — Check active session & return current user
    sessions.get("/current", requireAuth, (c) => {
        const user = c.get("user");
        return c.json({ user });
    });

    // DELETE /api/sessions/current — Logout (Destroy current session)
    sessions.delete("/current", requireAuth, async (c) => {
        const sessionIdHash = c.get("sessionIdHash");
        const user = c.get("user");

        await sessionsService.revokeByHash(sessionIdHash);

        deleteCookie(c, config.session.cookieName, {
            httpOnly: true,
            secure: config.isProduction,
            sameSite: "Lax",
            path: "/",
        });

        c.get("log")?.info(
            { event: "auth.logout.success", userId: user.id },
            "User logged out",
        );

        return c.body(null, 204);
    });

    return sessions;
}
