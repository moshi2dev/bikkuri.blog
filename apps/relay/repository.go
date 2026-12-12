package main

import (
	"context"
	"errors"
	"fmt"

	"fiatjaf.com/nostr"
	"fiatjaf.com/nostr/nip40"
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

func expired(e nostr.Event, now nostr.Timestamp) bool {
	until := nip40.GetExpiration(e.Tags)
	return until >= 0 && until <= now
}

func sameAddress(a, b nostr.Event) bool {
	if a.PubKey != b.PubKey || a.Kind != b.Kind {
		return false
	}
	return a.Kind.IsReplaceable() || (a.Kind.IsAddressable() && a.Tags.GetD() == b.Tags.GetD())
}

func deletes(request, target nostr.Event) bool {
	if request.Kind != nostr.KindDeletion || request.PubKey != target.PubKey || target.Kind == nostr.KindDeletion {
		return false
	}
	if request.Tags.ContainsAny("e", []string{target.ID.Hex()}) {
		return true
	}
	if target.CreatedAt > request.CreatedAt || !(target.Kind.IsAddressable() || target.Kind.IsReplaceable()) {
		return false
	}
	var d string
	if target.Kind.IsAddressable() {
		d = target.Tags.GetD()
	}
	addr := fmt.Sprintf("%d:%s:%s", target.Kind, target.PubKey.Hex(), d)
	return request.Tags.ContainsAny("a", []string{addr})
}
