-- name: SetMealShared :one
-- Pinning keeps the original pin time if it's already pinned.
UPDATE meals SET shared_at = CASE WHEN sqlc.arg(shared)::bool THEN COALESCE(shared_at, now()) END
WHERE id = sqlc.arg(id) AND user_id = sqlc.arg(user_id)
RETURNING *;

-- name: ListTavern :many
-- Newest pins first, keyset-paginated on (shared_at, id). Only cooks with a name appear.
SELECT sqlc.embed(m), u.username AS cook_username, u.picture_url AS cook_picture_url
FROM meals m
JOIN users u ON u.id = m.user_id
WHERE m.shared_at IS NOT NULL
  AND u.username IS NOT NULL
  AND (m.shared_at, m.id) < (sqlc.arg(before_at)::timestamptz, sqlc.arg(before_id)::uuid)
  AND (sqlc.narg(cook_id)::uuid IS NULL OR m.user_id = sqlc.narg(cook_id)::uuid)
ORDER BY m.shared_at DESC, m.id DESC
LIMIT sqlc.arg(page_size);

-- name: CountSharedMeals :one
SELECT count(*) FROM meals WHERE user_id = $1 AND shared_at IS NOT NULL;
