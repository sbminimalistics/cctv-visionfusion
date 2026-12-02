import { Hono } from "hono";
import { setCookie } from "hono/cookie";
import { z } from "zod";
import { config } from "../../config";
import type { AppVariables } from "../../types/hono";
import type { UsersService } from "./users.service";
import type { SessionsService } from "../sessions/sessions.service";

const createUserSchema = z.object({
    email: z.string().trim().email().max(255),
    username: z.string().trim().min(3).max(30).optional(),
    password: z.string().min(8).max(128),
});

export interface UsersControllerDeps {
    usersService: UsersService;
    sessionsService: SessionsService;
    requireAuth: ReturnType<
        typeof import("../../middleware/requireAuth").createRequireAuth
    >;
}

export function createUsersRoutes({
    usersService,
    sessionsService,
    requireAuth,
}: UsersControllerDeps) {
    const users = new Hono<{ Variables: AppVariables }>();

    // POST /api/users — Register a new user & auto-login
    users.post("/", async (c) => {
        const rawBody = await c.req.json().catch(() => null);
        const parsed = createUserSchema.safeParse(rawBody);

        if (!parsed.success) {
            return c.json(
                {
                    error: "Validation failed",
                    details: parsed.error.flatten().fieldErrors,
                },
                400,
            );
        }

        const ipAddress =
            c.req.header("x-forwarded-for")?.split(",")[0]?.trim() || null;
        const userAgent = c.req.header("user-agent") || null;

        // 1. Create the user in Postgres
        const user = await usersService.create({
            email: parsed.data.email,
            username: parsed.data.username,
            password: parsed.data.password,
        });

        // 2. Create initial session & set HttpOnly cookie
        const { rawToken, expiresAt } = await sessionsService.createForUser({
            userId: user.id,
            ipAddress,
            userAgent,
        });

        setCookie(c, config.session.cookieName, rawToken, {
            httpOnly: true,
            secure: config.isProduction,
            sameSite: "Lax",
            expires: expiresAt,
            path: "/",
        });

        c.get("log")?.info(
            { event: "auth.register.success", userId: user.id },
            "User registered",
        );

        return c.json(
            {
                user: {
                    id: user.id,
                    email: user.email,
                    username: user.username,
                    createdAt: user.created_at,
                },
            },
            201,
        );
    });

    // GET /api/users/me — Return currently authenticated user
    users.get("/me", requireAuth, (c) => {
        const user = c.get("user");
        return c.json({ user });
    });

    return users;
}
