-- name: SetMealShared :one
-- Pinning keeps the original pin time if it's already pinned. Tavern-only posts have no private
-- state to go back to; they're deleted instead.
UPDATE meals SET shared_at = CASE WHEN sqlc.arg(shared)::bool THEN COALESCE(shared_at, now()) END
WHERE id = sqlc.arg(id) AND user_id = sqlc.arg(user_id) AND NOT tavern_only
RETURNING *;

-- name: ListTavern :many
-- Newest pins first, keyset-paginated on (shared_at, id). Only cooks with a name appear.
SELECT sqlc.embed(m), u.username AS cook_username, u.picture_url AS cook_picture_url,
  (SELECT count(*) FROM meal_likes l WHERE l.meal_id = m.id) AS like_count,
  EXISTS (SELECT 1 FROM meal_likes l WHERE l.meal_id = m.id AND l.user_id = sqlc.arg(viewer_id)::uuid) AS liked
FROM meals m
JOIN users u ON u.id = m.user_id
WHERE m.shared_at IS NOT NULL
  AND u.username IS NOT NULL
  AND (m.shared_at, m.id) < (sqlc.arg(before_at)::timestamptz, sqlc.arg(before_id)::uuid)
  AND (sqlc.narg(cook_id)::uuid IS NULL OR m.user_id = sqlc.narg(cook_id)::uuid)
  AND (sqlc.narg(exclude_id)::uuid IS NULL OR m.user_id <> sqlc.narg(exclude_id)::uuid)
ORDER BY m.shared_at DESC, m.id DESC
LIMIT sqlc.arg(page_size);

-- name: CountSharedMeals :one
SELECT count(*) FROM meals WHERE user_id = $1 AND shared_at IS NOT NULL;

-- name: GetTavernPostOwner :one
-- The cook of a meal that's on the board; no rows when it isn't pinned or its cook has no name.
SELECT m.user_id
FROM meals m
JOIN users u ON u.id = m.user_id
WHERE m.id = $1 AND m.shared_at IS NOT NULL AND u.username IS NOT NULL;

-- name: LikeMeal :exec
INSERT INTO meal_likes (meal_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING;

-- name: UnlikeMeal :exec
DELETE FROM meal_likes WHERE meal_id = $1 AND user_id = $2;

-- name: CountMealLikes :one
SELECT count(*) FROM meal_likes WHERE meal_id = $1;
