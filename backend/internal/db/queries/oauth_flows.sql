-- name: CreateOAuthFlow :exec
INSERT INTO oauth_flows (provider, state_hash, secret_hash, code_verifier, nonce, return_url, link_user_id)
VALUES ($1, $2, $3, $4, $5, $6, $7);

-- name: DeleteExpiredOAuthFlows :exec
DELETE FROM oauth_flows WHERE expires_at <= now();

-- name: GetPendingOAuthFlow :one
SELECT * FROM oauth_flows
WHERE state_hash = $1 AND provider = $2 AND ticket_hash IS NULL AND expires_at > now();

-- name: CompleteOAuthFlow :exec
UPDATE oauth_flows SET ticket_hash = $2, result_user_id = $3 WHERE id = $1;

-- name: DeleteOAuthFlow :exec
DELETE FROM oauth_flows WHERE id = $1;

-- name: TakeOAuthFlow :one
-- One-time: finishing deletes the flow.
DELETE FROM oauth_flows
WHERE ticket_hash = $1 AND secret_hash = $2 AND result_user_id IS NOT NULL AND expires_at > now()
RETURNING provider, result_user_id, link_user_id;
