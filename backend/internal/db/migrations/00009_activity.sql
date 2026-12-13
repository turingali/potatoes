-- Analytics: one row per user per day they used the app (UTC days).
-- Gives daily/weekly/monthly active users and "came back" rates without storing any event detail.

-- +goose Up
CREATE TABLE user_activity_days (
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    day     date NOT NULL,
    PRIMARY KEY (user_id, day)
);
CREATE INDEX user_activity_days_day_idx ON user_activity_days (day);

-- Backfill from what we already know: sign-up days, meals logged and session use.
INSERT INTO user_activity_days (user_id, day)
SELECT id, (created_at AT TIME ZONE 'UTC')::date FROM users
UNION
SELECT user_id, (created_at AT TIME ZONE 'UTC')::date FROM meals
UNION
SELECT user_id, (last_used_at AT TIME ZONE 'UTC')::date FROM sessions
ON CONFLICT DO NOTHING;

-- +goose Down
DROP TABLE user_activity_days;
