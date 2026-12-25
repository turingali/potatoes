-- +goose Up
-- Admin sessions only come from the admin password. App sessions never open the admin site,
-- and admin sessions never open the API.
ALTER TABLE sessions ADD COLUMN admin boolean NOT NULL DEFAULT false;

-- One row each time someone starts or retries a recipe import, to limit how many they run a day.
-- Kept apart from recipes so deleting a recipe doesn't give the import back.
CREATE TABLE recipe_import_starts (
    user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    started_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX recipe_import_starts_by_user ON recipe_import_starts (user_id, started_at);

-- +goose Down
DROP TABLE recipe_import_starts;
DELETE FROM sessions WHERE admin;
ALTER TABLE sessions DROP COLUMN admin;
