-- name: CreateRecipeImport :one
-- A new import, or the recipe this user already has for the same reel.
INSERT INTO recipes (user_id, source_url, source_shortcode, upload_key)
VALUES ($1, $2, $3, $4)
ON CONFLICT (user_id, source_shortcode) WHERE source_shortcode IS NOT NULL
DO UPDATE SET updated_at = recipes.updated_at
RETURNING *;

-- name: CreateWrittenRecipe :one
INSERT INTO recipes (user_id, source_text) VALUES ($1, $2) RETURNING *;

-- name: RewriteRecipe :one
-- Try again with changed text, when the first text couldn't be read as a recipe.
UPDATE recipes SET
    status = 'processing', failure = NULL, attempts = 0, claimed_at = NULL, source_text = $3, updated_at = now()
WHERE id = $1 AND user_id = $2 AND status = 'failed' AND source_text IS NOT NULL
RETURNING *;

-- name: SetRecipeShared :one
-- The code is only used the first time; after that the recipe keeps its address.
UPDATE recipes SET
    share_code = COALESCE(share_code, sqlc.arg(code)),
    shared_at = CASE WHEN sqlc.arg(shared)::boolean THEN COALESCE(shared_at, now()) END
WHERE id = $1 AND user_id = $2 AND status = 'ready' AND source_text IS NOT NULL
RETURNING *;

-- name: GetSharedRecipe :one
SELECT sqlc.embed(r), u.username, i.id AS photo_id, i.storage_key, i.preview_key, i.width, i.height
FROM recipes r
JOIN users u ON u.id = r.user_id
LEFT JOIN recipe_images i ON i.id = r.cover_image_id
WHERE r.share_code = $1 AND r.shared_at IS NOT NULL AND r.status = 'ready';

-- name: SetRecipeCover :one
UPDATE recipes SET cover_image_id = sqlc.narg(cover_image_id), updated_at = now() WHERE id = $1 RETURNING *;

-- name: InsertRecipePhoto :one
INSERT INTO recipe_images (recipe_id, position, storage_key, preview_key, width, height)
VALUES ($1, 0, $2, $3, $4, $5)
RETURNING *;

-- name: GetRecipeByReel :one
SELECT * FROM recipes WHERE user_id = $1 AND source_shortcode = $2;

-- name: LockUser :exec
-- Makes one user's import starts wait for each other, so the limit can't be raced past.
SELECT id FROM users WHERE id = $1 FOR UPDATE;

-- name: CountRecentImportStarts :one
SELECT count(*) FROM recipe_import_starts
WHERE user_id = $1 AND started_at > now() - interval '24 hours';

-- name: AddImportStart :exec
INSERT INTO recipe_import_starts (user_id, recipe_id) VALUES ($1, sqlc.narg(recipe_id));

-- name: CountImportsThisMonth :one
-- Recipes imported from a reel or a video, or being imported now. Ones that failed don't count. Months are in UTC.
SELECT count(DISTINCT recipe_id) FROM recipe_import_starts
WHERE user_id = $1 AND NOT failed AND started_at >= date_trunc('month', now(), 'UTC');

-- name: GiveImportsBack :exec
UPDATE recipe_import_starts SET failed = true WHERE recipe_id = ANY(sqlc.arg(recipe_ids)::uuid[]);

-- name: DeleteOldImportStarts :exec
DELETE FROM recipe_import_starts
WHERE user_id = $1 AND started_at <= now() - interval '32 days';

-- name: ListRecipes :many
-- One row per recipe with its cover and whole-recipe totals; no transcript or steps.
SELECT r.id, r.status, r.failure, r.title, r.servings, r.source_url, r.source_author, r.created_at, r.updated_at,
       (r.source_text IS NOT NULL)::boolean AS written,
       ci.id AS cover_id, ci.storage_key AS cover_key, ci.width AS cover_width, ci.height AS cover_height,
       t.items, t.items_missing_kcal, t.kcal, t.protein_g, t.carbs_g, t.fat_g, t.fiber_g
FROM recipes r
LEFT JOIN recipe_images ci ON ci.id = r.cover_image_id
CROSS JOIN LATERAL (
    SELECT count(*)::int AS items,
           (count(*) FILTER (WHERE i.kcal IS NULL))::int AS items_missing_kcal,
           COALESCE(sum(i.kcal), 0)::int AS kcal,
           COALESCE(sum(i.protein_g), 0)::float8 AS protein_g,
           COALESCE(sum(i.carbs_g), 0)::float8 AS carbs_g,
           COALESCE(sum(i.fat_g), 0)::float8 AS fat_g,
           COALESCE(sum(i.fiber_g), 0)::float8 AS fiber_g
    FROM recipe_ingredients i WHERE i.recipe_id = r.id
) t
WHERE r.user_id = $1
ORDER BY r.created_at DESC;

-- name: GetRecipe :one
SELECT * FROM recipes WHERE id = $1 AND user_id = $2;

-- name: DeleteRecipe :many
-- Returns the image keys so the files can be removed after the rows.
WITH gone AS (
    DELETE FROM recipes r WHERE r.id = $1 AND r.user_id = $2 RETURNING r.id, r.upload_key
)
SELECT ri.storage_key FROM recipe_images ri JOIN gone ON ri.recipe_id = gone.id
UNION ALL
SELECT ri.preview_key FROM recipe_images ri JOIN gone ON ri.recipe_id = gone.id WHERE ri.preview_key IS NOT NULL
UNION ALL
SELECT gone.upload_key FROM gone WHERE gone.upload_key IS NOT NULL;

-- name: RequeueRecipe :one
-- Try a failed import again, optionally with an uploaded video instead of the link.
UPDATE recipes SET
    status = 'processing', failure = NULL, attempts = 0, claimed_at = NULL,
    upload_key = COALESCE(sqlc.narg(upload_key), upload_key),
    updated_at = now()
WHERE id = $1 AND user_id = $2 AND status = 'failed'
RETURNING *;

-- name: UpdateRecipe :one
-- The cover must be one of this recipe's own images; anything else leaves it unchanged.
UPDATE recipes r SET
    title = $3, servings = $4, steps = $5, updated_at = now(),
    cover_image_id = COALESCE(
        (SELECT i.id FROM recipe_images i WHERE i.id = sqlc.narg(cover_image_id) AND i.recipe_id = r.id),
        r.cover_image_id)
WHERE r.id = $1 AND r.user_id = $2 AND r.status = 'ready'
RETURNING *;

-- name: ListRecipeIngredients :many
SELECT * FROM recipe_ingredients WHERE recipe_id = ANY(sqlc.arg(recipe_ids)::uuid[]) ORDER BY recipe_id, position;

-- name: InsertRecipeIngredients :copyfrom
INSERT INTO recipe_ingredients (recipe_id, position, name, amount, unit, kcal, protein_g, carbs_g, fat_g, fiber_g, to_taste, guessed)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12);

-- name: DeleteRecipeIngredients :exec
DELETE FROM recipe_ingredients WHERE recipe_id = $1;

-- name: ListRecipeImages :many
SELECT * FROM recipe_images WHERE recipe_id = ANY(sqlc.arg(recipe_ids)::uuid[]) ORDER BY recipe_id, position;

-- name: DeleteRecipeImages :many
-- Drops the rows and returns their keys (to delete the files afterwards).
WITH gone AS (DELETE FROM recipe_images WHERE recipe_id = $1 RETURNING storage_key, preview_key)
SELECT storage_key FROM gone
UNION ALL
SELECT preview_key FROM gone WHERE preview_key IS NOT NULL;

-- name: InsertRecipeImages :copyfrom
INSERT INTO recipe_images (recipe_id, position, storage_key, width, height) VALUES ($1, $2, $3, $4, $5);

-- ---- Importer ----

-- name: ClaimRecipeJob :one
-- Take the oldest job nobody is working on. A claim lasts 10 minutes: a worker that died
-- mid-job loses it and the job runs again, up to 3 attempts.
UPDATE recipes SET claimed_at = now(), attempts = attempts + 1
WHERE id = (
    SELECT id FROM recipes
    WHERE status = 'processing' AND attempts < 3
      AND (claimed_at IS NULL OR claimed_at < now() - interval '10 minutes')
    ORDER BY created_at
    LIMIT 1
    FOR UPDATE SKIP LOCKED
)
RETURNING *;

-- name: FailStaleRecipeJobs :many
-- Jobs that used all their attempts and whose last claim expired.
UPDATE recipes SET status = 'failed', failure = 'error', claimed_at = NULL, updated_at = now()
WHERE status = 'processing' AND attempts >= 3 AND claimed_at < now() - interval '10 minutes'
RETURNING id;

-- name: FinishRecipeJob :exec
-- Call after inserting the images: the cover is picked by its position.
UPDATE recipes r SET
    status = 'ready', title = $2, servings = $3, steps = $4, caption = $5, transcript = $6,
    source_author = COALESCE(sqlc.narg(source_author), r.source_author),
    cover_image_id = (SELECT i.id FROM recipe_images i WHERE i.recipe_id = r.id AND i.position = sqlc.arg(cover_position)),
    upload_key = NULL, claimed_at = NULL, updated_at = now()
WHERE r.id = $1;

-- name: FailRecipeJob :exec
UPDATE recipes SET status = 'failed', failure = $2, claimed_at = NULL, updated_at = now()
WHERE id = $1;

-- name: ReleaseRecipeJob :exec
-- A transient error: let the next claim retry it right away (attempts already counted).
UPDATE recipes SET claimed_at = NULL WHERE id = $1;

-- name: PutBackRecipeJob :exec
-- The server is shutting down: the next one starts the job over, and this try doesn't count.
UPDATE recipes SET claimed_at = NULL, attempts = attempts - 1 WHERE id = $1;
