-- name: StartFoodWallLook :one
-- Starts this month's look, or carries on with one started in the last 3 days, so a big gallery or a
-- bad connection doesn't use it up. No row when this month's is over. Months are in UTC.
INSERT INTO food_wall_looks AS l (user_id) VALUES ($1)
ON CONFLICT (user_id) DO UPDATE
SET started_at = CASE WHEN l.started_at > now() - interval '3 days' THEN l.started_at ELSE now() END
WHERE l.started_at > now() - interval '3 days'
   OR l.started_at < date_trunc('month', now(), 'UTC')
RETURNING started_at;
