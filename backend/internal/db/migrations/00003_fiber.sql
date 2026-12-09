-- Track dietary fiber per food (optional, like the other nutrients).

-- +goose Up
ALTER TABLE meal_items ADD COLUMN fiber_g double precision CHECK (fiber_g >= 0);
ALTER TABLE saved_meal_items ADD COLUMN fiber_g double precision CHECK (fiber_g >= 0);

-- +goose Down
ALTER TABLE saved_meal_items DROP COLUMN fiber_g;
ALTER TABLE meal_items DROP COLUMN fiber_g;
