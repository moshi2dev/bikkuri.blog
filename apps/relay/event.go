package main

import (
	"errors"
	"fmt"

	"fiatjaf.com/nostr"
	"fiatjaf.com/nostr/nip40"
	"fiatjaf.com/nostr/nip70"
)

func validateEvent(e nostr.Event, now nostr.Timestamp) error {
	if !e.CheckID() || !e.VerifySignature() {
		return errors.New("invalid: id or signature")
	}
	if nip70.IsProtected(e) || nip70.HasEmbeddedProtected(e) {
		return errors.New("blocked: protected event")
	}
	if expired(e, now) {
		return errors.New("invalid: expired event")
	}
	for _, tag := range e.Tags {
		if len(tag) == 1 && tag[0] == "d" {
			return errors.New("invalid: missing d tag value")
		}
	}
	return nil
}

// 新しい投稿を受け付けるときに、既存の投稿を削除するか、保存自体を拒否するかを決める。
func reconcileEvents(old, incoming nostr.Event, now nostr.Timestamp) (removeOld bool, err error) {
	switch {
	case expired(old, now):
		return true, nil
	case old.ID == incoming.ID:
		return false, errDuplicate
	case deletes(old, incoming):
		return false, errDeleted
	case deletes(incoming, old):
		return true, nil
	case sameAddress(old, incoming):
		if !nostr.IsOlder(old, incoming) {
			return false, errDuplicate
		}
		return true, nil
	default:
		return false, nil
	}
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
