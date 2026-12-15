package relay

import (
	"encoding/json"
	"io"
	"net/http/httptest"
	"slices"
	"testing"

	"fiatjaf.com/nostr"

	"github.com/moshi2dev/bikkuri.blog/apps/relay/internal/config"
)

func TestRelayAdvertisesExpiration(t *testing.T) {
	handler := newServer(newRelay(nil, NewLogger(io.Discard, "")), config.Default())
	defer handler.Close()
	req := httptest.NewRequest("GET", "/", nil)
	req.Header.Set("Accept", "application/nostr+json")
	res := httptest.NewRecorder()
	handler.ServeHTTP(res, req)

	var info struct {
		SupportedNIPs []int `json:"supported_nips"`
	}
	if err := json.Unmarshal(res.Body.Bytes(), &info); err != nil {
		t.Fatal(err)
	}
	if !slices.Contains(info.SupportedNIPs, 40) {
		t.Fatalf("NIP-40 missing from supported_nips: %v", info.SupportedNIPs)
	}
}

func TestExpiration(t *testing.T) {
	event := nostr.Event{Kind: 1, CreatedAt: 10, Tags: nostr.Tags{{"expiration", "20"}}}
	if err := event.Sign(nostr.Generate()); err != nil {
		t.Fatal(err)
	}
	if err := validateEvent(event, 19); err != nil {
		t.Fatal(err)
	}
	if err := validateEvent(event, 20); err == nil {
		t.Fatal("accepted event at expiration")
	}

	// 投稿時の検証を通さず、保存後に期限が切れた状態を作る
	store, err := openStore(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	defer store.Close()
	if err := store.Save(t.Context(), event); err != nil {
		t.Fatal(err)
	}
	events, err := store.Query(t.Context(), []nostr.Filter{{}})
	if err != nil {
		t.Fatal(err)
	}
	if len(events) != 0 {
		t.Fatal("query returned expired event")
	}
}
