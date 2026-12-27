-- name: ListMeals :many
SELECT * FROM meals
WHERE user_id = sqlc.arg(user_id)
  AND NOT tavern_only
  AND eaten_at >= sqlc.arg(from_time)
  AND eaten_at < sqlc.arg(to_time)
ORDER BY eaten_at;

-- name: GetMeal :one
SELECT * FROM meals
WHERE id = $1 AND user_id = $2;

-- name: CreateMeal :one
INSERT INTO meals (user_id, eaten_at, meal_type, name, note)
VALUES ($1, $2, $3, $4, $5)
RETURNING *;

-- name: CreateTavernPost :one
INSERT INTO meals (user_id, eaten_at, meal_type, name, description, tavern_only, shared_at)
VALUES ($1, now(), $2, $3, $4, true, now())
RETURNING *;

-- name: UpdateMeal :one
UPDATE meals SET
    eaten_at   = $3,
    meal_type  = $4,
    name       = $5,
    note       = $6,
    updated_at = now()
WHERE id = $1 AND user_id = $2
RETURNING *;

-- name: DeleteMeal :execrows
DELETE FROM meals
WHERE id = $1 AND user_id = $2;

-- name: ListMealItems :many
SELECT * FROM meal_items
WHERE meal_id = ANY(sqlc.arg(meal_ids)::uuid[])
ORDER BY meal_id, position;

-- name: InsertMealItem :one
INSERT INTO meal_items (meal_id, position, name, amount, unit, kcal, protein_g, carbs_g, fat_g, fiber_g)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
RETURNING *;

-- name: DeleteMealItems :exec
DELETE FROM meal_items WHERE meal_id = $1;
