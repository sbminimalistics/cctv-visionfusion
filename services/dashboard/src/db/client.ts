// src/db/index.ts
import { Pool } from "pg";
import { Kysely, PostgresDialect, sql } from "kysely";
import type { DB } from "./types.js";
import { config } from "../config";

export type Database = Kysely<DB>;

const CLEANUP_INTERVAL_MS = 60 * 60 * 1000; // every 1 hour

let instance: Database | null = null;

export function getDb(): Database {
    if (instance) return instance;

    const pool = new Pool({
        host: config.db.host,
        port: config.db.port,
        database: config.db.name,
        user: config.db.user,
        password: config.db.pass,
        max: 10,
        idleTimeoutMillis: 20_000,
        connectionTimeoutMillis: 10_000,
    });

    pool.on("error", (err) => {
        console.error("Unexpected PostgreSQL idle client error", err);
    });

    instance = new Kysely<DB>({
        dialect: new PostgresDialect({ pool }),
    }).withSchema(config.db.schema!);

    cleanupExpiredSessions();
    const cleanupTimer = setInterval(
        cleanupExpiredSessions,
        CLEANUP_INTERVAL_MS,
    );
    cleanupTimer.unref();

    return instance;
}

export async function closeDb() {
    if (instance) {
        await instance.destroy();
        instance = null;
    }
}

async function cleanupExpiredSessions() {
    if (!instance) return;
    try {
        await instance.deleteFrom("sessions").where("sessions.expires_at", "<", sql<Date>`now()`).execute();
    } catch (err) {
        console.error("Failed to clean up expired sessions:", err);
    }
}
