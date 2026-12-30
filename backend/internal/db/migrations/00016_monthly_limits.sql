-- +goose Up
-- Which recipe a start was for, when it was imported from a reel or a video, to limit how many
-- someone imports a month. Not a reference, so deleting the recipe doesn't give the import back.
-- Empty for recipes people write, and for starts from before this.
ALTER TABLE recipe_import_starts
    ADD COLUMN recipe_id uuid,
    ADD COLUMN failed boolean NOT NULL DEFAULT false;

-- When each person last had their gallery's food checked, to limit how often they can.
CREATE TABLE food_wall_looks (
    user_id    uuid PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    started_at timestamptz NOT NULL DEFAULT now()
);

-- +goose Down
DROP TABLE food_wall_looks;
ALTER TABLE recipe_import_starts DROP COLUMN recipe_id, DROP COLUMN failed;
