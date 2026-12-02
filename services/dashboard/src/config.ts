import dotenv from "dotenv";

// load .env_dev in development, or .env otherwise
// by default won't overwrite real env vars
const envFile = process.env.NODE_ENV === "development" ? ".env_dev" : ".env";
dotenv.config({ path: envFile });

function requireEnv(name: string): string {
    const value = process.env[name];
    if (!value || value.trim() === "") {
        throw new Error(`missing required environment variable: ${name}`);
    }
    return value;
}

function requirePort(name: string): number {
    const raw = requireEnv(name);
    const port = Number(raw);
    if (!Number.isInteger(port) || port <= 0 || port > 65535) {
        throw new Error(`invalid port for ${name}: "${raw}"`);
    }
    return port;
}

export const config = {
    nodeEnv: process.env.NODE_ENV || "development",
    isProduction: process.env.NODE_ENV === "production",
    port: requirePort("BFF_PPORT"),
    apiPrefix: requirePort("BFF_API_PREFIX"),

    db: {
        host: requireEnv("DB_HOST"),
        port: requirePort("DB_PORT"),
        name: requireEnv("DB_NAME"),
        user: requireEnv("DASHBOARD_DB_USER"),
        pass: requireEnv("DASHBOARD_DB_PASS"),
        schema: requireEnv("DASHBOARD_DB_SCHEMA"),
    },

    session: {
        cookieName: "sid",
        ttlMs: 7 * 24 * 60 * 60 * 1000, // 7 days
    },

    backend: {
        host: requireEnv("BACKEND_API_HOST"),
        port: requirePort("BACKEND_API_PORT"),
        key: requireEnv("BACKEND_API_KEY"),
    },

    rmq: {
        host: requireEnv("RMQ_HOST"),
        port: requirePort("RMQ_PORT"),
        vhost: requireEnv("RMQ_VHOST"),
        user: requireEnv("DASHBOARD_RMQ_USER"),
        pass: requireEnv("DASHBOARD_RMQ_PASS"),
        queueDevideEventsTriggered: requireEnv(
            "RMQ_QUEUE_DASHBOARD_DEVICE_EVENTS_TRIGGERED",
        ),
        queueCompositeEventsTriggered: requireEnv(
            "RMQ_QUEUE_DASHBOARD_COMPOSITE_EVENTS_TRIGGERED",
        ),
    },
} as const;
