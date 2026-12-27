-- name: RecordActivity :exec
INSERT INTO user_activity_days (user_id, day)
VALUES ($1, (now() AT TIME ZONE 'UTC')::date)
ON CONFLICT DO NOTHING;

-- name: GetStatsTotals :one
WITH today AS (SELECT (now() AT TIME ZONE 'UTC')::date AS d)
SELECT
    (SELECT count(*) FROM users)::int AS users,
    (SELECT count(*) FROM users WHERE created_at >= now() - interval '7 days')::int AS new_users_7d,
    (SELECT count(*) FROM users WHERE created_at >= now() - interval '30 days')::int AS new_users_30d,
    (SELECT count(DISTINCT user_id) FROM user_activity_days, today WHERE day = today.d)::int AS active_1d,
    (SELECT count(DISTINCT user_id) FROM user_activity_days, today WHERE day > today.d - 7)::int AS active_7d,
    (SELECT count(DISTINCT user_id) FROM user_activity_days, today WHERE day > today.d - 30)::int AS active_30d,
    (SELECT count(*) FROM meals WHERE NOT tavern_only)::int AS meals,
    (SELECT count(*) FROM meals WHERE NOT tavern_only AND created_at >= now() - interval '7 days')::int AS meals_7d,
    (SELECT count(DISTINCT user_id) FROM meals WHERE NOT tavern_only)::int AS users_with_meals,
    (SELECT count(*) FROM meal_photos)::int AS photos,
    (SELECT count(*) FROM meals WHERE shared_at IS NOT NULL)::int AS pinned_meals,
    (SELECT count(DISTINCT user_id) FROM meals WHERE shared_at IS NOT NULL)::int AS pinning_cooks,
    -- Of users who signed up at least a day ago, how many used the app again on a later day.
    (SELECT count(*) FROM users u WHERE u.created_at < now() - interval '1 day')::int AS returnable_users,
    (SELECT count(*) FROM users u WHERE u.created_at < now() - interval '1 day' AND EXISTS (
        SELECT 1 FROM user_activity_days a
        WHERE a.user_id = u.id AND a.day > (u.created_at AT TIME ZONE 'UTC')::date
    ))::int AS returned_users;

-- name: GetStatsDaily :many
-- The last 30 UTC days, oldest first, zero-filled.
SELECT
    d::date AS day,
    (SELECT count(*) FROM users u WHERE (u.created_at AT TIME ZONE 'UTC')::date = d::date)::int AS new_users,
    (SELECT count(*) FROM user_activity_days a WHERE a.day = d::date)::int AS active_users,
    (SELECT count(*) FROM meals m WHERE NOT m.tavern_only AND (m.created_at AT TIME ZONE 'UTC')::date = d::date)::int AS meals
FROM generate_series((now() AT TIME ZONE 'UTC')::date - 29, (now() AT TIME ZONE 'UTC')::date, interval '1 day') AS d
ORDER BY d;
