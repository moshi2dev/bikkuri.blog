package main

import (
	"context"
	"encoding/binary"

	"fiatjaf.com/nostr"
	"github.com/dgraph-io/badger/v4"
)

const (
	defaultLimit = 250
	maxResults   = 1000
)

type badgerStore struct{ db *badger.DB }

func openStore(path string) (*badgerStore, error) {
	db, err := badger.Open(badger.DefaultOptions(path))
	if err != nil {
		return nil, err
	}
	if err := db.Update(importLegacy); err != nil {
		db.Close()
		return nil, err
	}
	return &badgerStore{db}, nil
}

func (s *badgerStore) Close() error { return s.db.Close() }

// キーの昇順で新しい投稿から読み、同じ秒では ID の小さい順にする。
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
			switch {
			case expired(old, now):
				return tx.Delete(key)
			case old.ID == e.ID:
				return errDuplicate
			case deletes(old, e):
				return errDeleted
			case deletes(e, old):
				return tx.Delete(key)
			case sameAddress(old, e):
				if !nostr.IsOlder(old, e) {
					return errDuplicate
				}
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
