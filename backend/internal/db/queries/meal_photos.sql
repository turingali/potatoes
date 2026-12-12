-- name: ListMealPhotos :many
SELECT * FROM meal_photos
WHERE meal_id = ANY(sqlc.arg(meal_ids)::uuid[])
ORDER BY created_at;

-- name: InsertMealPhoto :one
INSERT INTO meal_photos (meal_id, storage_key, width, height)
VALUES ($1, $2, $3, $4)
RETURNING *;

-- name: DeleteMealPhotos :many
-- Returns the storage keys so the files can be removed too.
DELETE FROM meal_photos WHERE meal_id = $1
RETURNING storage_key;
