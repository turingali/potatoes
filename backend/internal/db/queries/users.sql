-- name: GetUserByID :one
SELECT * FROM users WHERE id = $1;

-- name: GetUserByEmail :one
SELECT * FROM users WHERE lower(email) = lower(sqlc.arg(email));

-- name: GetUserByGoogleSub :one
SELECT * FROM users WHERE google_sub = $1;

-- name: CreateUser :one
INSERT INTO users (email, google_sub, name, picture_url)
VALUES ($1, $2, $3, $4)
RETURNING *;

-- name: UpdateGoogleProfile :one
-- Links a Google account and refreshes name/picture on every sign-in.
UPDATE users SET google_sub = $2, email = $3, name = $4, picture_url = $5
WHERE id = $1
RETURNING *;
