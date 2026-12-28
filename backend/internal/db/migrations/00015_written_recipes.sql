-- Recipes people write themselves, and sharing them as a web page.

-- +goose Up
ALTER TABLE recipes
    -- What the person wrote. Null for recipes made from a video.
    ADD COLUMN source_text text,
    -- The end of the recipe's web address (/r/name-code). Kept when sharing is turned off, so
    -- links already sent work again if it's turned back on.
    ADD COLUMN share_code text UNIQUE,
    -- When it was last shared; null means the link is off.
    ADD COLUMN shared_at timestamptz;

ALTER TABLE recipe_ingredients
    -- "Salt to taste". The amount is still the usual one, so nutrition counts it.
    ADD COLUMN to_taste boolean NOT NULL DEFAULT false,
    -- The amount wasn't given, so it was estimated. Cleared once someone checks the recipe.
    ADD COLUMN guessed boolean NOT NULL DEFAULT false;

-- The photo cropped for link previews (WhatsApp and others). Only on photos people add themselves.
ALTER TABLE recipe_images ADD COLUMN preview_key text;

-- +goose Down
DELETE FROM recipes WHERE source_text IS NOT NULL;
ALTER TABLE recipe_images DROP COLUMN preview_key;
ALTER TABLE recipe_ingredients DROP COLUMN guessed, DROP COLUMN to_taste;
ALTER TABLE recipes DROP COLUMN shared_at, DROP COLUMN share_code, DROP COLUMN source_text;
