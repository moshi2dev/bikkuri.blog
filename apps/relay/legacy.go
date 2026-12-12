package main

import (
	"bytes"
	"encoding/binary"
	"fmt"
	"io"

	"fiatjaf.com/nostr"
	"github.com/dgraph-io/badger/v4"
)

// 旧 eventstore の生データだけを一度取り込む。旧キーと索引は変更しない。
func importLegacy(tx *badger.Txn) error {
	marker := []byte("schema/1")
	if _, err := tx.Get(marker); err != badger.ErrKeyNotFound {
		return err
	}
	it := tx.NewIterator(badger.DefaultIteratorOptions)
	defer it.Close()
	prefix := []byte{0}
	for it.Seek(prefix); it.ValidForPrefix(prefix); it.Next() {
		item := it.Item()
		if len(item.Key()) != 5 {
			continue
		}
		data, err := item.ValueCopy(nil)
		if err != nil {
			return err
		}
		e, err := decodeLegacy(data)
		if err != nil {
			return fmt.Errorf("旧投稿 %x の読み込みに失敗しました: %w", item.Key(), err)
		}
		if err := put(tx, e); err != nil {
			return err
		}
	}
	return tx.Set(marker, []byte{1})
}

func decodeLegacy(data []byte) (nostr.Event, error) {
	var e nostr.Event
	r := bytes.NewReader(data)
	var created uint32
	var count uint16
	read := func(v any) error { return binary.Read(r, binary.BigEndian, v) }
	text := func() (string, error) {
		var size uint16
		if err := read(&size); err != nil {
			return "", err
		}
		b := make([]byte, size)
		_, err := io.ReadFull(r, b)
		return string(b), err
	}
	for _, v := range []any{&e.ID, &e.PubKey, &e.Sig, &created, &e.Kind} {
		if err := read(v); err != nil {
			return e, err
		}
	}
	e.CreatedAt = nostr.Timestamp(created)
	content, err := text()
	if err != nil {
		return e, err
	}
	e.Content = content
	if err := read(&count); err != nil {
		return e, err
	}
	e.Tags = make(nostr.Tags, count)
	for i := range e.Tags {
		n, err := r.ReadByte()
		if err != nil {
			return e, err
		}
		for range n {
			value, err := text()
			if err != nil {
				return e, err
			}
			if _, err := r.ReadByte(); err != nil {
				return e, err
			}
			e.Tags[i] = append(e.Tags[i], value)
		}
	}
	if !e.CheckID() || !e.VerifySignature() {
		return e, fmt.Errorf("invalid legacy event")
	}
	return e, nil
}
