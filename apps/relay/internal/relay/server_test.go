package relay

import (
	"context"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"fiatjaf.com/nostr"
	"github.com/coder/websocket"
	"github.com/coder/websocket/wsjson"

	"github.com/moshi2dev/bikkuri.blog/apps/relay/internal/config"
)

func TestServer(t *testing.T) {
	t.Run("NIP-11 の CORS とプリフライトに対応する", testNIP11CORS)
	t.Run("再起動後は最新の未削除の投稿だけを返し、一時イベントは残さない", testPersistence)
	t.Run("イベント配信中も購読と解除を繰り返せる", testConcurrentSubscriptions)
	t.Run("終了時は接続を切断してから保存処理の完了を待つ", testCloseWaitsForStorage)
}

func testNIP11CORS(t *testing.T) {
	handler := newServer(nil, config.Default())
	tests := []struct {
		name       string
		method     string
		accept     string
		statusCode int
	}{
		{name: "リレー情報", method: http.MethodGet, accept: "application/nostr+json", statusCode: http.StatusOK},
		{name: "プリフライト", method: http.MethodOptions, statusCode: http.StatusNoContent},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			req := httptest.NewRequest(tt.method, "/", nil)
			req.Header.Set("Origin", "http://localhost:5173")
			req.Header.Set("Access-Control-Request-Method", "GET")
			req.Header.Set("Access-Control-Request-Headers", "accept")
			if tt.accept != "" {
				req.Header.Set("Accept", tt.accept)
			}
			res := httptest.NewRecorder()
			handler.ServeHTTP(res, req)
			if res.Code != tt.statusCode {
				t.Fatalf("status = %d, want %d", res.Code, tt.statusCode)
			}
			for header, want := range map[string]string{
				"Access-Control-Allow-Origin":  "*",
				"Access-Control-Allow-Headers": "*",
				"Access-Control-Allow-Methods": "GET, OPTIONS",
			} {
				if got := res.Header().Get(header); got != want {
					t.Errorf("%s = %q, want %q", header, got, want)
				}
			}
		})
	}
}

func testPersistence(t *testing.T) {
	path := t.TempDir()
	ctx, cancel := context.WithTimeout(t.Context(), 10*time.Second)
	defer cancel()

	withClient := func(check func(*websocket.Conn)) {
		t.Helper()
		db, err := openStore(path)
		if err != nil {
			t.Fatal(err)
		}
		defer func() {
			if err := db.Close(); err != nil {
				t.Error(err)
			}
		}()
		relay := newServer(newRelay(db, NewLogger(io.Discard, "")), config.Default())
		defer relay.Close()
		server := httptest.NewServer(relay)
		defer server.Close()
		client, _, err := websocket.Dial(ctx, "ws"+strings.TrimPrefix(server.URL, "http"), nil)
		if err != nil {
			t.Fatal(err)
		}
		defer client.CloseNow()
		check(client)
	}

	sign := func(key nostr.SecretKey, kind nostr.Kind, when nostr.Timestamp, content string, tags ...nostr.Tag) nostr.Event {
		t.Helper()
		event := nostr.Event{Kind: kind, CreatedAt: when, Content: content, Tags: tags}
		if err := event.Sign(key); err != nil {
			t.Fatal(err)
		}
		return event
	}
	key := nostr.Generate()
	now := nostr.Now()
	d := nostr.Tag{"d", "first"}
	old := sign(key, 30023, now-1, "初稿", d)
	a := sign(key, 30023, now, "編集後\n本文", d)
	b := sign(key, 30023, now, "同じ秒の編集", d)
	if a.ID.Hex() > b.ID.Hex() {
		a, b = b, a
	}
	other := sign(key, 30023, now, "別の記事", nostr.Tag{"d", "second"})
	anotherAuthor := sign(nostr.Generate(), 30023, now, "別の著者", d)
	note := sign(key, 1, now, "短文")
	deleted := sign(key, 1, now-1, "削除対象")
	deletion := sign(key, 5, now, "", nostr.Tag{"e", deleted.ID.Hex()})
	var extra []nostr.Event
	want := map[nostr.ID]bool{a.ID: true, other.ID: true, anotherAuthor.ID: true, note.ID: true}
	for _, slug := range []string{"post-long", "post", "", strings.Repeat("x", 101), "topic"} {
		tags := nostr.Tags{{"d", slug}}
		if slug == "post-long" {
			tags = append(tags, nostr.Tag{"t", "topic"})
		}
		first := sign(key, 30023, now-2, "旧版"+slug, tags...)
		if slug == "" {
			first = sign(key, 30023, now-2, "識別子なし")
		}
		last := sign(key, 30023, now-1, "新版"+slug, tags...)
		extra = append(extra, first, last)
		want[last.ID] = true
	}
	ephemeral := sign(key, 20001, now, "一時イベント")

	send := func(t *testing.T, client *websocket.Conn, msg ...any) {
		t.Helper()
		if err := wsjson.Write(ctx, client, msg); err != nil {
			t.Fatal(err)
		}
	}

	read := func(t *testing.T, client *websocket.Conn) nostr.Envelope {
		t.Helper()
		_, data, err := client.Read(ctx)
		if err != nil {
			t.Fatal(err)
		}
		msg, err := nostr.ParseMessage(string(data))
		if err != nil {
			t.Fatal(err)
		}
		return msg
	}

	withClient(func(client *websocket.Conn) {
		publish := func(event nostr.Event, accepted bool) {
			t.Helper()
			send(t, client, "EVENT", event)
			msg := read(t, client)
			reply, ok := msg.(*nostr.OKEnvelope)
			if !ok || reply.OK != accepted || reply.EventID != event.ID {
				t.Errorf("publish %q: %v", event.Content, msg)
			}
		}
		invalid := note
		invalid.Sig[0] ^= 1
		publish(invalid, false)
		invalid = note
		invalid.Content = "改変"
		publish(invalid, false)
		for _, event := range []nostr.Event{old, other, anotherAuthor, b, a, note} {
			publish(event, true)
		}
		for _, event := range extra {
			publish(event, true)
		}
		publish(deleted, true)
		publish(deletion, true)
		publish(deleted, false)

		send(t, client, "REQ", "articles", nostr.Filter{Kinds: []nostr.Kind{30023}, LimitZero: true})
		if _, ok := read(t, client).(*nostr.EOSEEnvelope); !ok {
			t.Fatal("expected EOSE")
		}
		for _, event := range []nostr.Event{b, old, a} {
			publish(event, true)
		}

		send(t, client, "REQ", "live", nostr.Filter{Kinds: []nostr.Kind{20001}})
		if _, ok := read(t, client).(*nostr.EOSEEnvelope); !ok {
			t.Fatal("expected EOSE")
		}
		send(t, client, "EVENT", ephemeral)
		var ack, received bool
		for range 2 {
			switch msg := read(t, client).(type) {
			case *nostr.OKEnvelope:
				ack = msg.OK && msg.EventID == ephemeral.ID
				if !ack {
					t.Fatal(msg.Reason)
				}
			case *nostr.EventEnvelope:
				received = msg.ID == ephemeral.ID && msg.SubscriptionID != nil && *msg.SubscriptionID == "live"
				if !received {
					t.Fatal(msg)
				}
			default:
				t.Fatalf("unexpected response: %v", msg)
			}
		}
		if !ack || !received {
			t.Fatal("expected OK and EVENT")
		}
		send(t, client, "CLOSE", "live")
		publish(ephemeral, false)
		send(t, client, "REQ", "single", nostr.Filter{Authors: []nostr.PubKey{a.PubKey}, Tags: nostr.TagMap{"d": {"first"}}}, nostr.Filter{IDs: []nostr.ID{a.ID}})
		if got, ok := read(t, client).(*nostr.EventEnvelope); !ok || got.ID != a.ID {
			t.Fatalf("article: %v", got)
		}
		if _, ok := read(t, client).(*nostr.EOSEEnvelope); !ok {
			t.Fatal("expected exactly one match")
		}
	})

	withClient(func(client *websocket.Conn) {
		send(t, client, "REQ", "saved", nostr.Filter{Kinds: []nostr.Kind{1, 30023, 20001}})

		for {
			switch msg := read(t, client).(type) {
			case *nostr.EventEnvelope:
				if !want[msg.ID] || msg.GetID() != msg.ID {
					t.Errorf("unexpected event: %s", msg)
				}
				delete(want, msg.ID)
			case *nostr.EOSEEnvelope:
				if len(want) != 0 {
					t.Errorf("missing events: %v", want)
				}
				return
			default:
				t.Fatalf("unexpected response: %v", msg)
			}
		}
	})
}

func testConcurrentSubscriptions(t *testing.T) {
	db, err := openStore(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	core := newRelay(db, NewLogger(io.Discard, ""))
	relay := newServer(core, config.Default())
	defer relay.Close()
	server := httptest.NewServer(relay)
	defer server.Close()
	ctx, cancel := context.WithTimeout(t.Context(), 10*time.Second)
	defer cancel()
	client, _, err := websocket.Dial(ctx, "ws"+strings.TrimPrefix(server.URL, "http"), nil)
	if err != nil {
		t.Fatal(err)
	}
	defer client.CloseNow()
	event := nostr.Event{Kind: 20001, CreatedAt: nostr.Now()}
	if err := event.Sign(nostr.Generate()); err != nil {
		t.Fatal(err)
	}
	done := make(chan struct{})
	go func() {
		defer close(done)
		for ctx.Err() == nil {
			core.publish(ctx, event)
			time.Sleep(time.Microsecond)
		}
	}()
	defer func() { cancel(); <-done }()
	for i := range 50 {
		id := fmt.Sprint(i)
		if err := wsjson.Write(ctx, client, []any{"REQ", id, nostr.Filter{Kinds: []nostr.Kind{20001}}}); err != nil {
			t.Fatal(err)
		}
		for {
			var reply []any
			if err := wsjson.Read(ctx, client, &reply); err != nil {
				t.Fatal(err)
			}
			if reply[0] == "EOSE" && reply[1] == id {
				break
			}
		}
		if err := wsjson.Write(ctx, client, []any{"CLOSE", id}); err != nil {
			t.Fatal(err)
		}
	}
}

type blockedStore struct {
	Repository
	entered, release chan struct{}
}

func (s blockedStore) Save(context.Context, nostr.Event) error {
	close(s.entered)
	<-s.release
	return nil
}

func testCloseWaitsForStorage(t *testing.T) {
	entered, release := make(chan struct{}), make(chan struct{})
	relay := newServer(newRelay(blockedStore{entered: entered, release: release}, NewLogger(io.Discard, "")), config.Default())
	server := httptest.NewServer(relay)
	defer server.Close()
	ctx, cancel := context.WithTimeout(t.Context(), 5*time.Second)
	defer cancel()
	client, _, err := websocket.Dial(ctx, "ws"+strings.TrimPrefix(server.URL, "http"), nil)
	if err != nil {
		t.Fatal(err)
	}
	defer client.CloseNow()
	event := nostr.Event{Kind: 1, CreatedAt: nostr.Now()}
	if err := event.Sign(nostr.Generate()); err != nil {
		t.Fatal(err)
	}
	if err := wsjson.Write(ctx, client, []any{"EVENT", event}); err != nil {
		t.Fatal(err)
	}
	select {
	case <-entered:
	case <-ctx.Done():
		t.Fatal(ctx.Err())
	}
	done := make(chan struct{})
	go func() { relay.Close(); close(done) }()
	if _, _, err := client.Read(ctx); err == nil || ctx.Err() != nil {
		t.Error("expected WebSocket disconnect during shutdown")
	}
	select {
	case <-done:
		t.Error("closed before storage returned")
	default:
	}
	close(release)
	select {
	case <-done:
	case <-ctx.Done():
		t.Fatal(ctx.Err())
	}
}
