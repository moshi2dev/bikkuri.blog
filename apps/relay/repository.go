package main

import (
	"context"
	"errors"

	"fiatjaf.com/nostr"
)

const (
	defaultLimit = 250
	maxResults   = 1000
)

var (
	errDuplicate = errors.New("duplicate: already stored or superseded")
	errDeleted   = errors.New("blocked: event was deleted")
)

// Save は置換や削除も含めて一括で確定し、配信すべき新規投稿だけに nil を返す。
type Repository interface {
	Save(context.Context, nostr.Event) error
	Query(context.Context, []nostr.Filter) ([]nostr.Event, error)
}
