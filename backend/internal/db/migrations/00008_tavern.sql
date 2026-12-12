-- The Tavern: cook names (public usernames) and meals pinned to the shared board.

-- +goose Up
ALTER TABLE users ADD COLUMN username text;
CREATE UNIQUE INDEX users_username_idx ON users (lower(username));

-- NULL = private (the default). Set when pinned; cleared when unpinned.
ALTER TABLE meals ADD COLUMN shared_at timestamptz;
CREATE INDEX meals_shared_idx ON meals (shared_at DESC, id DESC) WHERE shared_at IS NOT NULL;

-- +goose Down
DROP INDEX meals_shared_idx;
ALTER TABLE meals DROP COLUMN shared_at;
DROP INDEX users_username_idx;
ALTER TABLE users DROP COLUMN username;
