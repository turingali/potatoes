-- name: FoodWallLooksOver :one
-- The app allows one look a month. Here it's two, so signing in again or a new phone, where the wall
-- starts over, isn't refused. A look can be finished for 3 days. Months are in UTC.
SELECT EXISTS (
    SELECT 1 FROM food_wall_looks
    WHERE user_id = $1 AND looks >= 2
      AND started_at <= now() - interval '3 days'
      AND started_at >= date_trunc('month', now(), 'UTC')
);

-- name: CountFoodWallLook :exec
-- Call after an answer: carries on with a look from the last 3 days, or starts one.
INSERT INTO food_wall_looks AS l (user_id) VALUES ($1)
ON CONFLICT (user_id) DO UPDATE SET
    started_at = now(),
    looks = CASE WHEN l.started_at >= date_trunc('month', now(), 'UTC') THEN l.looks + 1 ELSE 1 END
WHERE l.started_at <= now() - interval '3 days';
