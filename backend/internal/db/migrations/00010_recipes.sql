-- Recipes imported from a reel (link or uploaded video): the importer fills them in
-- asynchronously, then they're ordinary editable recipes.

-- +goose Up
CREATE TABLE recipes (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    status      text NOT NULL DEFAULT 'processing' CHECK (status IN ('processing', 'ready', 'failed')),
    -- Why it failed; set only when status = 'failed'.
    failure     text CHECK (failure IN ('fetch_failed', 'too_long', 'no_speech', 'not_recipe', 'error')),
    CHECK ((status = 'failed') = (failure IS NOT NULL)),
    -- Instagram reel the recipe came from (canonical URL + shortcode for de-duplication).
    source_url       text,
    source_shortcode text,
    source_author    text,
    -- Temporary R2 key of an uploaded video; removed once processed.
    upload_key  text,
    title       text NOT NULL DEFAULT '',
    servings    double precision NOT NULL DEFAULT 1 CHECK (servings > 0),
    steps       text[] NOT NULL DEFAULT '{}',
    caption     text,
    transcript  text,
    -- Importer bookkeeping: a job is claimed for a while, and retried a few times.
    attempts    integer NOT NULL DEFAULT 0,
    claimed_at  timestamptz,
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX recipes_by_user ON recipes (user_id, created_at DESC);
-- The importer's queue: only unfinished jobs are indexed.
CREATE INDEX recipes_pending ON recipes (created_at) WHERE status = 'processing';
-- Importing the same reel twice returns the recipe you already have.
CREATE UNIQUE INDEX recipes_user_reel ON recipes (user_id, source_shortcode) WHERE source_shortcode IS NOT NULL;

-- Same shape as meal_items, so a serving can be logged as a meal.
CREATE TABLE recipe_ingredients (
    id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    recipe_id uuid NOT NULL REFERENCES recipes (id) ON DELETE CASCADE,
    position  integer NOT NULL,
    name      text NOT NULL CHECK (length(name) > 0),
    amount    double precision NOT NULL CHECK (amount > 0),
    unit      text NOT NULL CHECK (unit IN ('g', 'ml', 'cup', 'tbsp', 'tsp', 'scoop', 'piece', 'serving')),
    kcal      integer CHECK (kcal >= 0),
    protein_g double precision CHECK (protein_g >= 0),
    carbs_g   double precision CHECK (carbs_g >= 0),
    fat_g     double precision CHECK (fat_g >= 0),
    fiber_g   double precision CHECK (fiber_g >= 0),
    UNIQUE (recipe_id, position)
);

-- Stills picked from the video, in the order they appear.
CREATE TABLE recipe_images (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    recipe_id   uuid NOT NULL REFERENCES recipes (id) ON DELETE CASCADE,
    position    integer NOT NULL,
    storage_key text NOT NULL,
    width       integer NOT NULL,
    height      integer NOT NULL,
    UNIQUE (recipe_id, position)
);

-- Which still is shown as the recipe's picture.
ALTER TABLE recipes ADD COLUMN cover_image_id uuid REFERENCES recipe_images (id) ON DELETE SET NULL;

-- +goose Down
ALTER TABLE recipes DROP COLUMN cover_image_id;
DROP TABLE recipe_images;
DROP TABLE recipe_ingredients;
DROP TABLE recipes;
