-- A meal becomes a container of items (Oat meal = oats + milk + whey).
-- Saved meals are reusable templates with the same item structure.

-- +goose Up
CREATE TABLE meal_items (
    id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    meal_id   uuid NOT NULL REFERENCES meals (id) ON DELETE CASCADE,
    position  integer NOT NULL,
    name      text NOT NULL CHECK (length(name) > 0),
    amount    double precision NOT NULL CHECK (amount > 0),
    unit      text NOT NULL CHECK (unit IN ('g', 'ml', 'cup', 'tbsp', 'tsp', 'scoop', 'piece', 'serving')),
    kcal      integer CHECK (kcal >= 0),
    protein_g double precision CHECK (protein_g >= 0),
    carbs_g   double precision CHECK (carbs_g >= 0),
    fat_g     double precision CHECK (fat_g >= 0),
    UNIQUE (meal_id, position)
);

-- Every existing single-food meal becomes a meal with one item.
INSERT INTO meal_items (meal_id, position, name, amount, unit, kcal, protein_g, carbs_g, fat_g)
SELECT id, 0, name, amount, unit, kcal, protein_g, carbs_g, fat_g FROM meals;

ALTER TABLE meals
    DROP COLUMN amount,
    DROP COLUMN unit,
    DROP COLUMN kcal,
    DROP COLUMN protein_g,
    DROP COLUMN carbs_g,
    DROP COLUMN fat_g;

CREATE TABLE saved_meals (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    name       text NOT NULL CHECK (length(name) > 0),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX saved_meals_user_id_idx ON saved_meals (user_id);

CREATE TABLE saved_meal_items (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    saved_meal_id uuid NOT NULL REFERENCES saved_meals (id) ON DELETE CASCADE,
    position      integer NOT NULL,
    name          text NOT NULL CHECK (length(name) > 0),
    amount        double precision NOT NULL CHECK (amount > 0),
    unit          text NOT NULL CHECK (unit IN ('g', 'ml', 'cup', 'tbsp', 'tsp', 'scoop', 'piece', 'serving')),
    kcal          integer CHECK (kcal >= 0),
    protein_g     double precision CHECK (protein_g >= 0),
    carbs_g       double precision CHECK (carbs_g >= 0),
    fat_g         double precision CHECK (fat_g >= 0),
    UNIQUE (saved_meal_id, position)
);

-- +goose Down
DROP TABLE saved_meal_items;
DROP TABLE saved_meals;

ALTER TABLE meals
    ADD COLUMN amount    double precision,
    ADD COLUMN unit      text,
    ADD COLUMN kcal      integer,
    ADD COLUMN protein_g double precision,
    ADD COLUMN carbs_g   double precision,
    ADD COLUMN fat_g     double precision;

-- Multi-item meals collapse to their first item (old schema can't hold more).
UPDATE meals m SET
    amount = i.amount,
    unit = CASE WHEN i.unit IN ('g', 'ml', 'serving', 'piece') THEN i.unit ELSE 'serving' END,
    kcal = i.kcal, protein_g = i.protein_g, carbs_g = i.carbs_g, fat_g = i.fat_g
FROM meal_items i
WHERE i.meal_id = m.id AND i.position = 0;

DELETE FROM meals WHERE amount IS NULL;

ALTER TABLE meals
    ALTER COLUMN amount SET NOT NULL,
    ALTER COLUMN unit SET NOT NULL,
    ADD CHECK (amount > 0),
    ADD CHECK (unit IN ('g', 'ml', 'serving', 'piece')),
    ADD CHECK (kcal >= 0),
    ADD CHECK (protein_g >= 0),
    ADD CHECK (carbs_g >= 0),
    ADD CHECK (fat_g >= 0);

DROP TABLE meal_items;
