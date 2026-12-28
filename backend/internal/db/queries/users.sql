-- name: GetUserByID :one
SELECT * FROM users WHERE id = $1;

-- name: GetUserByEmail :one
SELECT * FROM users WHERE lower(email) = lower(sqlc.arg(email));

-- name: GetUserByIdentity :one
SELECT u.* FROM users u
JOIN user_identities i ON i.user_id = u.id
WHERE i.provider = $1 AND i.subject = $2;

-- name: CreateUser :one
INSERT INTO users (email, name, picture_url)
VALUES ($1, $2, $3)
RETURNING *;

-- name: UpdateUserProfile :one
-- From the primary provider (Google): overwrite with whatever it sends.
UPDATE users SET
    email       = COALESCE(sqlc.narg(email), email),
    name        = COALESCE(sqlc.narg(name), name),
    picture_url = COALESCE(sqlc.narg(picture_url), picture_url)
WHERE users.id = sqlc.arg(id)
RETURNING *;

-- name: FillUserProfile :one
-- From other providers: only fill gaps; an email is skipped if another user already has it.
UPDATE users SET
    email = COALESCE(users.email, CASE WHEN NOT EXISTS (
        SELECT 1 FROM users o WHERE lower(o.email) = lower(sqlc.narg(email))
    ) THEN sqlc.narg(email) END),
    name        = COALESCE(users.name, sqlc.narg(name)),
    picture_url = COALESCE(users.picture_url, sqlc.narg(picture_url))
WHERE users.id = sqlc.arg(id)
RETURNING *;

-- name: HasIdentity :one
SELECT EXISTS (SELECT 1 FROM user_identities WHERE user_id = $1 AND provider = $2);

-- name: CreateIdentity :exec
INSERT INTO user_identities (user_id, provider, subject) VALUES ($1, $2, $3);

-- name: ListIdentities :many
SELECT provider, created_at FROM user_identities WHERE user_id = $1 ORDER BY created_at;

-- name: DeleteIdentity :execrows
-- Never removes the last one, so nobody locks themselves out.
DELETE FROM user_identities i
WHERE i.user_id = $1 AND i.provider = $2
  AND (SELECT count(*) FROM user_identities WHERE user_id = $1) > 1;

-- name: SetUsername :one
UPDATE users SET username = sqlc.arg(username) WHERE id = sqlc.arg(id) RETURNING *;

-- name: GetUserByUsername :one
SELECT * FROM users WHERE lower(username) = lower(sqlc.arg(username));

-- name: SetUsernameIfMissing :one
-- Assigns a starting cook name; never overwrites one the person chose.
UPDATE users SET username = sqlc.arg(username)
WHERE id = sqlc.arg(id) AND username IS NULL
RETURNING *;

-- name: SetGoals :one
UPDATE users SET
    daily_kcal_goal    = sqlc.arg(kcal),
    daily_protein_goal = sqlc.arg(protein_g),
    daily_carbs_goal   = sqlc.arg(carbs_g),
    daily_fat_goal     = sqlc.arg(fat_g),
    daily_fiber_goal   = sqlc.arg(fiber_g)
WHERE id = sqlc.arg(id)
RETURNING *;
