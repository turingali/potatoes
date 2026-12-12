-- Google sign-in and per-user sessions.

-- +goose Up
ALTER TABLE users
    ADD COLUMN google_sub  text UNIQUE,
    ADD COLUMN name        text,
    ADD COLUMN picture_url text;

-- One row per signed-in device. Only a SHA-256 of the token is stored, so a database
-- leak doesn't hand out working sessions.
CREATE TABLE sessions (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    token_hash   bytea NOT NULL UNIQUE,
    created_at   timestamptz NOT NULL DEFAULT now(),
    last_used_at timestamptz NOT NULL DEFAULT now(),
    expires_at   timestamptz NOT NULL
);
CREATE INDEX sessions_user_id_idx ON sessions (user_id);

-- +goose Down
DROP TABLE sessions;
ALTER TABLE users
    DROP COLUMN picture_url,
    DROP COLUMN name,
    DROP COLUMN google_sub;
