CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email CITEXT UNIQUE NOT NULL,
    username CITEXT UNIQUE,
    password_hash TEXT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    email_verified_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE sessions (
    id_hash BYTEA PRIMARY KEY, -- 32-byte SHA-256 hash of the raw session cookie token
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL,
    user_agent TEXT,
    ip_address INET -- Native Postgres IP type for security logs
);

-- Index to quickly find or revoke all sessions for a specific user (e.g., on password change)
CREATE INDEX idx_sessions_user_id ON sessions(user_id);

-- Index to make background cleanup of expired sessions fast
CREATE INDEX idx_sessions_expires_at ON sessions(expires_at);