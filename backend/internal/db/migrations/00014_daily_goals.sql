-- Each person's own daily goals. They're chosen together, so all five are set or none are;
-- daily_kcal_goal has been there, unused, since the first migration.

-- +goose Up
UPDATE users SET daily_kcal_goal = NULL WHERE daily_kcal_goal IS NOT NULL;
ALTER TABLE users
    ADD COLUMN daily_protein_goal integer CHECK (daily_protein_goal > 0),
    ADD COLUMN daily_carbs_goal   integer CHECK (daily_carbs_goal > 0),
    ADD COLUMN daily_fat_goal     integer CHECK (daily_fat_goal > 0),
    ADD COLUMN daily_fiber_goal   integer CHECK (daily_fiber_goal > 0),
    ADD CONSTRAINT users_daily_goals_together CHECK (
        num_nonnulls(daily_kcal_goal, daily_protein_goal, daily_carbs_goal, daily_fat_goal, daily_fiber_goal) IN (0, 5)
    );

-- +goose Down
ALTER TABLE users
    DROP CONSTRAINT users_daily_goals_together,
    DROP COLUMN daily_fiber_goal,
    DROP COLUMN daily_fat_goal,
    DROP COLUMN daily_carbs_goal,
    DROP COLUMN daily_protein_goal;
