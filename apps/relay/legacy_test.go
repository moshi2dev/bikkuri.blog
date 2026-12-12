package main

import (
	"encoding/hex"
	"testing"

	"fiatjaf.com/nostr"
	"github.com/dgraph-io/badger/v4"
)

func TestLegacyImport(t *testing.T) {
	// 旧リレーの eventstore v0.16.2 が書き込んだ署名済みの記事。
	raw, err := hex.DecodeString("d0408a8ce16ccbc1b3ef660439e4383eebd5a8563125444a4a9af452524d85284e255a361c6aa1243de8ebda7ebfefb5c4c4612258fb318ca908cbe4e9064a60d2452b58828d6322c47a898d77c5537e62ecbfc7e101478bdfd56cc8e50558eeb15ef6bebe9a3ba06622082889648c00f53bd109e3d136d70b27e30211737bcd0000006475470009e697a7e8a898e4ba8b00020200016400000761727469636c65000200057469746c65000006e9a18ce5908d00")
	if err != nil {
		t.Fatal(err)
	}
	path := t.TempDir()
	db, err := badger.Open(badger.DefaultOptions(path))
	if err != nil {
		t.Fatal(err)
	}
	if err := db.Update(func(tx *badger.Txn) error { return tx.Set([]byte{0, 0, 0, 0, 1}, raw) }); err != nil {
		t.Fatal(err)
	}
	if err := db.Close(); err != nil {
		t.Fatal(err)
	}
	store, err := openStore(path)
	if err != nil {
		t.Fatal(err)
	}
	defer store.Close()
	events, err := store.Query(t.Context(), []nostr.Filter{{Kinds: []nostr.Kind{30023}}})
	if err != nil || len(events) != 1 || events[0].Content != "旧記事" || events[0].Tags.GetD() != "article" {
		t.Fatalf("legacy events %v, error %v", events, err)
	}
}
