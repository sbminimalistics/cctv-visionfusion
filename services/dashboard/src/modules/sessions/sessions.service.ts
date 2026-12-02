import crypto from "node:crypto";
import { config } from "../../config";
import type { Database } from "../../db/client";
import type { UsersService } from "../users/users.service";

export class TooManyLoginAttemptsError extends Error {
  constructor(public readonly retryAfterSeconds: number) {
    super(`Too many login attempts. Retry in ${retryAfterSeconds}s.`);
    this.name = "TooManyLoginAttemptsError";
  }
}

interface LoginAttemptRecord {
  failures: number;
  blockedUntil: number;
  lastAttemptAt: number;
}

// bounded in-memory cooldown tracker (prevents OOM under credential stuffing)
const MAX_TRACKED_KEYS = 25000;
const STALE_ENTRY_MS = 30 * 60 * 1000; // 30 minutes

function hashToken(rawToken: string): Buffer {
  return crypto.createHash("sha256").update(rawToken).digest();
}

function generateRawToken(): string {
  // 32 bytes (256 bits) of cryptographic randomness encoded as base64url (43 chars)
  return crypto.randomBytes(32).toString("base64url");
}

function computeCooldownMs(failures: number): number {
  if (failures <= 3) return 0;
  if (failures === 4) return 30000;       // 30 seconds
  if (failures === 5) return 2 * 60000;   // 2 minutes
  return 15 * 60_000;                     // 15 minutes for 6+ failures
}

export function createSessionsService({
  db,
  usersService,
}: {
  db: Database;
  usersService: UsersService;
}) {
  const attemptMap = new Map<string, LoginAttemptRecord>();

  // periodic background sweep to evict expired cooldown records
  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [key, record] of attemptMap) {
      if (now > record.blockedUntil && now - record.lastAttemptAt > STALE_ENTRY_MS) {
        attemptMap.delete(key);
      }
    }
  }, 5 * 60_000);
  cleanupTimer.unref(); // ensures this timer never prevents Node from shutting down cleanly

  function recordFailedAttempt(key: string) {
    const now = Date.now();
    const existing = attemptMap.get(key);
    const failures = (existing?.failures ?? 0) + 1;
    const cooldownMs = computeCooldownMs(failures);

    // evict oldest entry if map reaches capacity (Map preserves insertion order)
    if (!existing && attemptMap.size >= MAX_TRACKED_KEYS) {
      const oldestKey = attemptMap.keys().next().value;
      if (oldestKey) attemptMap.delete(oldestKey);
    }

    attemptMap.set(key, {
      failures,
      blockedUntil: cooldownMs > 0 ? now + cooldownMs : 0,
      lastAttemptAt: now,
    });
  }

  return {
    /**
     * authenticates a user, enforces progressive in-memory cooldowns,
     * and creates a new Postgres session on success
     */
    async login({
      identifier,
      password,
      ipAddress,
      userAgent,
    }: {
      identifier: string;
      password: string;
      ipAddress: string;
      userAgent: string | null;
    }) {
      const normalizedId = identifier.trim().toLowerCase();
      const attemptKey = `${ipAddress}:${normalizedId}`;
      const now = Date.now();

      // check active cooldown before touching DB or Argon2
      const record = attemptMap.get(attemptKey);
      if (record && now < record.blockedUntil) {
        const retryAfterSeconds = Math.ceil((record.blockedUntil - now) / 1000);
        throw new TooManyLoginAttemptsError(retryAfterSeconds);
      }

      // verify username/email + password via UsersService
      const user = await usersService.verifyCredentials(identifier, password);

      if (!user) {
        recordFailedAttempt(attemptKey);
        return null;
      }

      // clear failure counter on successful login
      attemptMap.delete(attemptKey);

      // create session row in Postgres
      const session = await this.createForUser({
        userId: user.id,
        ipAddress: ipAddress === "unknown" ? null : ipAddress,
        userAgent,
      });

      return {
        user,
        ...session,
      };
    },

    /**
     * creates a new session directly for an already-authenticated user ID
     * (used by both login and auto-login after user registration)
     */
    async createForUser({
      userId,
      ipAddress,
      userAgent,
    }: {
      userId: string;
      ipAddress: string | null;
      userAgent: string | null;
    }) {
      const rawToken = generateRawToken();
      const idHash = hashToken(rawToken);
      const expiresAt = new Date(Date.now() + config.session.ttlMs);

      await db
        .insertInto("sessions")
        .values({
          id_hash: idHash,
          user_id: userId,
          expires_at: expiresAt,
          ip_address: ipAddress,
          user_agent: userAgent,
        })
        .execute();

      return { rawToken, expiresAt };
    },

    /**
     * validates an incoming raw cookie token against Postgres,
     * extends `expires_at` only if the session is past 50% of its lifetime (avoids DB write amplification)
     */
    async validate(rawToken: string) {
      const idHash = hashToken(rawToken);
      const now = new Date();

      const row = await db
        .selectFrom("sessions")
        .innerJoin("users", "users.id", "sessions.user_id")
        .select([
          "sessions.id_hash as idHash",
          "sessions.expires_at as expiresAt",
          "users.id as userId",
          "users.email as email",
          "users.username as username",
          "users.is_active as isActive",
        ])
        .where("sessions.id_hash", "=", idHash)
        .where("sessions.expires_at", ">", now)
        .where("users.is_active", "=", true)
        .executeTakeFirst();

      if (!row) {
        return null;
      }

      // sliding expiration: only update Postgres if less than half of TTL remains
      const remainingMs = row.expiresAt.getTime() - now.getTime();
      if (remainingMs < config.session.ttlMs / 2) {
        const newExpiresAt = new Date(now.getTime() + config.session.ttlMs);
        await db
          .updateTable("sessions")
          .set({
            last_seen_at: now,
            expires_at: newExpiresAt,
          })
          .where("id_hash", "=", idHash)
          .execute();
      }

      return {
        idHash: row.idHash,
        user: {
          id: row.userId,
          email: row.email,
          username: row.username,
        },
      };
    },

    /**
     * revokes a single session (used by logout)
     */
    async revokeByHash(idHash: Buffer) {
      await db.deleteFrom("sessions").where("id_hash", "=", idHash).execute();
    },

    /**
     * revokes all sessions for a user (useful after password change or account compromise)
     */
    async revokeAllForUser(userId: string) {
      await db.deleteFrom("sessions").where("user_id", "=", userId).execute();
    },

    /**
     * deletes expired sessions from Postgres (call periodically via cron/interval)
     */
    async deleteExpired() {
      const result = await db
        .deleteFrom("sessions")
        .where("expires_at", "<=", new Date())
        .executeTakeFirst();
      return Number(result.numDeletedRows ?? 0);
    },
  };
}

export type SessionsService = ReturnType<typeof createSessionsService>;
