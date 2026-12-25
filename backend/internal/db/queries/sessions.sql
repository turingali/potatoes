-- name: CreateSession :exec
INSERT INTO sessions (user_id, token_hash, expires_at)
VALUES ($1, $2, now() + interval '180 days');

-- name: GetActiveSession :one
SELECT id, user_id, last_used_at FROM sessions
WHERE token_hash = $1 AND expires_at > now() AND NOT admin;

-- name: CreateAdminSession :exec
-- Fixed length, matching the admin cookie.
INSERT INTO sessions (user_id, token_hash, expires_at, admin)
VALUES ($1, $2, now() + interval '7 days', true);

-- name: GetActiveAdminSession :one
SELECT id, user_id FROM sessions
WHERE token_hash = $1 AND expires_at > now() AND admin;

-- name: TouchSession :exec
-- Sliding expiry: a session used at least every 180 days never expires.
UPDATE sessions SET last_used_at = now(), expires_at = now() + interval '180 days'
WHERE id = $1;

-- name: DeleteSession :exec
DELETE FROM sessions WHERE id = $1;

-- name: DeleteExpiredSessions :exec
DELETE FROM sessions WHERE user_id = $1 AND expires_at <= now();
