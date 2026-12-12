package api

import (
	"context"
	"errors"
	"fmt"

	"github.com/danielgtaylor/huma/v2"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"potatoes/backend/internal/db/dbgen"
)

// Sign-in providers. The values are stored in user_identities.provider.
const (
	ProviderGoogle   = "google"
	ProviderStrava   = "strava"
	ProviderChessCom = "chesscom"
)

var providerNames = map[string]string{
	ProviderGoogle:   "Google",
	ProviderStrava:   "Strava",
	ProviderChessCom: "Chess.com",
}

// Identity is a verified account at a sign-in provider.
type Identity struct {
	Provider string
	Subject  string // the provider's stable user ID
	// Email is only set when the provider says it's verified; it's what links a new
	// provider to an existing potatoes account. Strava never sends one.
	Email   string
	Name    string
	Picture string
}

// resolveIdentity maps a provider account to a potatoes user.
//
// Signing in (linkTo nil): the user already linked to it; else the user with the same verified
// email, which gets it linked; else a new user.
// Connecting (linkTo set): link it to that user, unless it already belongs to someone else.
func (s *Server) resolveIdentity(ctx context.Context, id Identity, linkTo *uuid.UUID) (dbgen.User, error) {
	name := providerNames[id.Provider]
	var user dbgen.User
	err := s.inTx(ctx, func(q *dbgen.Queries) error {
		existing, err := q.GetUserByIdentity(ctx, dbgen.GetUserByIdentityParams{Provider: id.Provider, Subject: id.Subject})
		switch {
		case err == nil:
			if linkTo != nil && existing.ID != *linkTo {
				return huma.Error409Conflict(fmt.Sprintf("This %s account is already connected to a different potatoes account.", name))
			}
			user, err = s.refreshProfile(ctx, q, existing.ID, id)
			return err
		case !errors.Is(err, pgx.ErrNoRows):
			return err
		}

		var target *dbgen.User
		if linkTo != nil {
			u, err := q.GetUserByID(ctx, *linkTo)
			if err != nil {
				return err
			}
			target = &u
		} else if id.Email != "" {
			u, err := q.GetUserByEmail(ctx, id.Email)
			if err == nil {
				target = &u
			} else if !errors.Is(err, pgx.ErrNoRows) {
				return err
			}
		}

		if target == nil {
			created, err := q.CreateUser(ctx, dbgen.CreateUserParams{
				Email: optional(id.Email), Name: optional(id.Name), PictureUrl: optional(id.Picture),
			})
			if err != nil {
				return err
			}
			target = &created
		} else {
			has, err := q.HasIdentity(ctx, dbgen.HasIdentityParams{UserID: target.ID, Provider: id.Provider})
			if err != nil {
				return err
			}
			if has {
				// Same email (or same account) but a different provider login: don't swap it.
				if linkTo != nil {
					return huma.Error409Conflict(fmt.Sprintf("A different %s account is already connected. Disconnect it first.", name))
				}
				return huma.Error409Conflict(fmt.Sprintf("This email is linked to a different %s account.", name))
			}
		}

		if err := q.CreateIdentity(ctx, dbgen.CreateIdentityParams{
			UserID: target.ID, Provider: id.Provider, Subject: id.Subject,
		}); err != nil {
			return err
		}
		user, err = s.refreshProfile(ctx, q, target.ID, id)
		return err
	})
	return user, err
}

// refreshProfile copies name, photo and email from the provider. Google is the primary
// profile and overwrites; the others only fill in what's missing.
func (s *Server) refreshProfile(ctx context.Context, q *dbgen.Queries, userID uuid.UUID, id Identity) (dbgen.User, error) {
	if id.Provider == ProviderGoogle {
		return q.UpdateUserProfile(ctx, dbgen.UpdateUserProfileParams{
			ID: userID, Email: optional(id.Email), Name: optional(id.Name), PictureUrl: optional(id.Picture),
		})
	}
	return q.FillUserProfile(ctx, dbgen.FillUserProfileParams{
		ID: userID, Email: optional(id.Email), Name: optional(id.Name), PictureUrl: optional(id.Picture),
	})
}

func optional(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}
