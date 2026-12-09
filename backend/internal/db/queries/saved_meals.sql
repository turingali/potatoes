-- name: ListSavedMeals :many
SELECT * FROM saved_meals
WHERE user_id = $1
ORDER BY lower(name), created_at;

-- name: GetSavedMeal :one
SELECT * FROM saved_meals
WHERE id = $1 AND user_id = $2;

-- name: CreateSavedMeal :one
INSERT INTO saved_meals (user_id, name)
VALUES ($1, $2)
RETURNING *;

-- name: UpdateSavedMeal :one
UPDATE saved_meals SET
    name       = $3,
    updated_at = now()
WHERE id = $1 AND user_id = $2
RETURNING *;

-- name: DeleteSavedMeal :execrows
DELETE FROM saved_meals
WHERE id = $1 AND user_id = $2;

-- name: ListSavedMealItems :many
SELECT * FROM saved_meal_items
WHERE saved_meal_id = ANY(sqlc.arg(saved_meal_ids)::uuid[])
ORDER BY saved_meal_id, position;

-- name: InsertSavedMealItem :one
INSERT INTO saved_meal_items (saved_meal_id, position, name, amount, unit, kcal, protein_g, carbs_g, fat_g, fiber_g)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
RETURNING *;

-- name: DeleteSavedMealItems :exec
DELETE FROM saved_meal_items WHERE saved_meal_id = $1;
