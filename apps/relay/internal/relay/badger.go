package relay

import (
	"context"
	"encoding/binary"

	"fiatjaf.com/nostr"
	"github.com/dgraph-io/badger/v4"
)

type badgerStore struct{ db *badger.DB }

func openStore(path string) (*badgerStore, error) {
	db, err := badger.Open(badger.DefaultOptions(path))
	if err != nil {
		return nil, err
	}
	return &badgerStore{db}, nil
}

func (s *badgerStore) Close() error { return s.db.Close() }

// NIP-01: キーの昇順で投稿を新しい順に取得し、同じ秒では ID の辞書順に並べる
func put(tx *badger.Txn, e nostr.Event) error {
	key := binary.BigEndian.AppendUint64([]byte("event/"), ^uint64(e.CreatedAt))
	data, err := e.MarshalJSON()
	if err != nil {
		return err
	}
	return tx.Set(append(key, e.ID[:]...), data)
}

func scan(ctx context.Context, tx *badger.Txn, visit func([]byte, nostr.Event) error) error {
	it := tx.NewIterator(badger.DefaultIteratorOptions)
	defer it.Close()
	prefix := []byte("event/")
	for it.Seek(prefix); it.ValidForPrefix(prefix); it.Next() {
		if err := ctx.Err(); err != nil {
			return err
		}
		item := it.Item()
		data, err := item.ValueCopy(nil)
		if err != nil {
			return err
		}
		var e nostr.Event
		if err := e.UnmarshalJSON(data); err != nil {
			return err
		}
		if err := visit(item.KeyCopy(nil), e); err != nil {
			return err
		}
	}
	return ctx.Err()
}

func (s *badgerStore) Save(ctx context.Context, e nostr.Event) error {
	return s.db.Update(func(tx *badger.Txn) error {
		now := nostr.Now()
		err := scan(ctx, tx, func(key []byte, old nostr.Event) error {
			removeOld, err := reconcileEvents(old, e, now)
			if err != nil {
				return err
			}
			if removeOld {
				return tx.Delete(key)
			}
			return nil
		})
		if err != nil {
			return err
		}
		return put(tx, e)
	})
}

func (s *badgerStore) Query(ctx context.Context, filters []nostr.Filter) ([]nostr.Event, error) {
	var events []nostr.Event
	counts := make([]int, len(filters))
	now := nostr.Now()
	err := s.db.View(func(tx *badger.Txn) error {
		return scan(ctx, tx, func(_ []byte, e nostr.Event) error {
			if expired(e, now) {
				return nil
			}
			matched := false
			for i, f := range filters {
				limit := f.Limit
				if limit <= 0 {
					limit = defaultLimit
				}
				// NIP-01: limit は履歴にだけ適用し、0 の場合はそのフィルターの履歴を返さない
				if !f.LimitZero && counts[i] < limit && f.Matches(e) {
					counts[i]++
					matched = true
				}
			}
			if matched && len(events) < maxResults {
				events = append(events, e)
			}
			return nil
		})
	})
	return events, err
}
