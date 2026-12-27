-- Likes on Tavern posts: one per person per pinned meal.

-- +goose Up
CREATE TABLE meal_likes (
    meal_id    uuid NOT NULL REFERENCES meals (id) ON DELETE CASCADE,
    user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (meal_id, user_id)
);

CREATE INDEX meal_likes_by_user ON meal_likes (user_id);

-- +goose Down
DROP TABLE meal_likes;
