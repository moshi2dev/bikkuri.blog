package badger

import (
	"context"
	"fmt"
	"math"

	"github.com/dgraph-io/badger/v4"
	"github.com/fiatjaf/eventstore"
	"github.com/fiatjaf/eventstore/internal"
	"github.com/nbd-wtf/go-nostr"
)

func (b *BadgerBackend) ReplaceEvent(ctx context.Context, evt *nostr.Event) error {
	b.writeMu.Lock()
	defer b.writeMu.Unlock()
	// sanity checking
	if evt.CreatedAt > math.MaxUint32 || evt.Kind > math.MaxUint16 {
		return fmt.Errorf("event with values out of expected boundaries")
	}

	return b.Update(func(txn *badger.Txn) error {
		filter := nostr.Filter{Limit: 1, Kinds: []int{evt.Kind}, Authors: []string{evt.PubKey}}
		var identifier *string
		if nostr.IsAddressableKind(evt.Kind) {
			// 最初の d タグを完全一致で比較し、タグがない場合も空文字として扱う。
			d := evt.Tags.GetD()
			identifier = &d
		}

		// now we fetch the past events, whatever they are, delete them and then save the new
		results, err := b.query(txn, filter, 10, identifier) // in theory limit could be just 1 and this should work
		if err != nil {
			return fmt.Errorf("failed to query past events with %s: %w", filter, err)
		}

		for _, previous := range results {
			if internal.IsOlder(previous.Event, evt) {
				if _, err := b.delete(txn, previous.Event); err != nil {
					return fmt.Errorf("failed to delete event %s for replacing: %w", previous.Event.ID, err)
				}
			} else {
				// there is a newer event already stored, so we won't store this
				return eventstore.ErrDupEvent
			}
		}
		return b.save(txn, evt)
	})
}
