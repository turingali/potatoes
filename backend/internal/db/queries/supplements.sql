-- ---- Catalog ----

-- name: ListSupplementCategories :many
SELECT * FROM supplement_categories ORDER BY position;

-- name: ListSupplementBrands :many
SELECT * FROM supplement_brands ORDER BY category_slug, position;

-- ---- User's stack ----

-- name: ListUserSupplements :many
SELECT s.*, c.name AS category_name
FROM user_supplements s
JOIN supplement_categories c ON c.slug = s.category_slug
WHERE s.user_id = $1 AND s.archived_at IS NULL
ORDER BY c.position, s.created_at;

-- name: GetUserSupplement :one
SELECT s.*, c.name AS category_name
FROM user_supplements s
JOIN supplement_categories c ON c.slug = s.category_slug
WHERE s.id = $1 AND s.user_id = $2 AND s.archived_at IS NULL;

-- name: CreateUserSupplement :one
INSERT INTO user_supplements (
    user_id, category_slug, brand, product_name, dose_amount, dose_unit,
    kcal, protein_g, carbs_g, fat_g, fiber_g
) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
RETURNING id;

-- name: UpdateUserSupplement :execrows
UPDATE user_supplements SET
    category_slug = $3,
    brand         = $4,
    product_name  = $5,
    dose_amount   = $6,
    dose_unit     = $7,
    kcal          = $8,
    protein_g     = $9,
    carbs_g       = $10,
    fat_g         = $11,
    fiber_g       = $12,
    updated_at    = now()
WHERE id = $1 AND user_id = $2 AND archived_at IS NULL;

-- name: BackfillIntakeNutrition :execrows
-- Check-offs saved before the supplement had any nutrition get its current values,
-- but only where the dose matches — a different dose would need different numbers.
UPDATE supplement_intakes i SET
    kcal      = s.kcal,
    protein_g = s.protein_g,
    carbs_g   = s.carbs_g,
    fat_g     = s.fat_g,
    fiber_g   = s.fiber_g
FROM user_supplements s
WHERE s.id = i.supplement_id
  AND i.supplement_id = $1
  AND i.user_id = $2
  AND i.kcal IS NULL AND i.protein_g IS NULL AND i.carbs_g IS NULL
  AND i.fat_g IS NULL AND i.fiber_g IS NULL
  AND i.dose_amount = s.dose_amount
  AND i.dose_unit = s.dose_unit;

-- name: ArchiveUserSupplement :execrows
UPDATE user_supplements SET archived_at = now(), updated_at = now()
WHERE id = $1 AND user_id = $2 AND archived_at IS NULL;

-- name: CategoryExists :one
SELECT EXISTS (SELECT 1 FROM supplement_categories WHERE slug = $1);

-- ---- Intakes ----

-- name: ListSupplementIntakes :many
SELECT i.*, s.category_slug, s.brand, s.product_name, c.name AS category_name
FROM supplement_intakes i
JOIN user_supplements s ON s.id = i.supplement_id
JOIN supplement_categories c ON c.slug = s.category_slug
WHERE i.user_id = sqlc.arg(user_id)
  AND i.taken_at >= sqlc.arg(from_time)
  AND i.taken_at < sqlc.arg(to_time)
ORDER BY i.taken_at;

-- name: CreateSupplementIntake :one
-- Copies the supplement's current dose and nutrition into the intake.
INSERT INTO supplement_intakes (
    user_id, supplement_id, taken_at, dose_amount, dose_unit,
    kcal, protein_g, carbs_g, fat_g, fiber_g
)
SELECT s.user_id, s.id, sqlc.arg(taken_at), s.dose_amount, s.dose_unit,
       s.kcal, s.protein_g, s.carbs_g, s.fat_g, s.fiber_g
FROM user_supplements s
WHERE s.id = sqlc.arg(supplement_id) AND s.user_id = sqlc.arg(user_id) AND s.archived_at IS NULL
RETURNING id;

-- name: GetSupplementIntake :one
SELECT i.*, s.category_slug, s.brand, s.product_name, c.name AS category_name
FROM supplement_intakes i
JOIN user_supplements s ON s.id = i.supplement_id
JOIN supplement_categories c ON c.slug = s.category_slug
WHERE i.id = $1 AND i.user_id = $2;

-- name: DeleteSupplementIntake :execrows
DELETE FROM supplement_intakes WHERE id = $1 AND user_id = $2;
