-- +goose Up
CREATE TABLE users (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email           text NOT NULL UNIQUE,
    password_hash   text,
    timezone        text NOT NULL DEFAULT 'UTC',
    daily_kcal_goal integer CHECK (daily_kcal_goal > 0),
    created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE meals (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    eaten_at   timestamptz NOT NULL,
    meal_type  text NOT NULL CHECK (meal_type IN ('breakfast', 'lunch', 'dinner', 'snack')),
    name       text NOT NULL CHECK (length(name) > 0),
    amount     double precision NOT NULL CHECK (amount > 0),
    unit       text NOT NULL CHECK (unit IN ('g', 'ml', 'serving', 'piece')),
    kcal       integer CHECK (kcal >= 0),
    protein_g  double precision CHECK (protein_g >= 0),
    carbs_g    double precision CHECK (carbs_g >= 0),
    fat_g      double precision CHECK (fat_g >= 0),
    note       text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX meals_user_eaten_at_idx ON meals (user_id, eaten_at);

CREATE TABLE meal_photos (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    meal_id     uuid NOT NULL REFERENCES meals (id) ON DELETE CASCADE,
    storage_key text NOT NULL,
    width       integer NOT NULL,
    height      integer NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX meal_photos_meal_id_idx ON meal_photos (meal_id);

-- +goose Down
DROP TABLE meal_photos;
DROP TABLE meals;
DROP TABLE users;
