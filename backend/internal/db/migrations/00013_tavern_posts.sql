-- Dishes posted straight to the Tavern, without logging them as eaten. They're meals so they share
-- photos, likes and paging, but tavern_only keeps them out of the food log and its totals.

-- +goose Up
ALTER TABLE meals
    ADD COLUMN tavern_only boolean NOT NULL DEFAULT false,
    -- Public, unlike note.
    ADD COLUMN description text;

-- +goose Down
DELETE FROM meals WHERE tavern_only;
ALTER TABLE meals
    DROP COLUMN description,
    DROP COLUMN tavern_only;
