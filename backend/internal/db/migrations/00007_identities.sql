-- Sign-in providers beyond Google (Strava, Chess.com): one row per linked account.
-- Strava gives no email, so a user may now have none.

-- +goose Up
CREATE TABLE user_identities (
    user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    provider   text NOT NULL CHECK (provider IN ('google', 'strava', 'chesscom')),
    subject    text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (provider, subject),
    UNIQUE (user_id, provider)
);

INSERT INTO user_identities (user_id, provider, subject)
SELECT id, 'google', google_sub FROM users WHERE google_sub IS NOT NULL;

ALTER TABLE users DROP COLUMN google_sub;
ALTER TABLE users ALTER COLUMN email DROP NOT NULL;

-- A browser sign-in in progress. The app holds `secret`; the provider's redirect delivers
-- `ticket`; both are needed to finish, so neither a stolen redirect nor a phished link is enough.
-- Only hashes are stored. Rows live 10 minutes and are deleted when used.
CREATE TABLE oauth_flows (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    provider       text NOT NULL,
    state_hash     bytea NOT NULL UNIQUE,
    secret_hash    bytea NOT NULL,
    code_verifier  text NOT NULL,
    nonce          text NOT NULL,
    return_url     text NOT NULL,
    link_user_id   uuid REFERENCES users (id) ON DELETE CASCADE,
    ticket_hash    bytea UNIQUE,
    result_user_id uuid REFERENCES users (id) ON DELETE CASCADE,
    expires_at     timestamptz NOT NULL DEFAULT now() + interval '10 minutes'
);

-- +goose Down
DROP TABLE oauth_flows;
ALTER TABLE users ADD COLUMN google_sub text UNIQUE;
UPDATE users u SET google_sub = i.subject
FROM user_identities i WHERE i.user_id = u.id AND i.provider = 'google';
DROP TABLE user_identities;
-- Fails if any user has no email (signed up with Strava); delete those users first.
ALTER TABLE users ALTER COLUMN email SET NOT NULL;
