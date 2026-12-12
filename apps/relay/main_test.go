package main

import (
	"context"
	"fmt"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/coder/websocket"
	"github.com/coder/websocket/wsjson"
	"github.com/fiatjaf/eventstore/badger"
	"github.com/fiatjaf/khatru"
	"github.com/nbd-wtf/go-nostr"
)

func TestPersistence(t *testing.T) {
	path := t.TempDir()
	ctx, cancel := context.WithTimeout(t.Context(), 10*time.Second)
	defer cancel()

	start := func(t *testing.T) *websocket.Conn {
		t.Helper()
		db := &badger.BadgerBackend{Path: path}
		if err := db.Init(); err != nil {
			t.Fatal(err)
		}
		t.Cleanup(db.Close)
		relay := newRelay(db)
		t.Cleanup(relay.Close)
		server := httptest.NewServer(relay)
		t.Cleanup(server.Close)
		client, _, err := websocket.Dial(ctx, "ws"+strings.TrimPrefix(server.URL, "http"), nil)
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { client.CloseNow() })
		return client
	}

	sign := func(key string, kind int, when nostr.Timestamp, content string, tags ...nostr.Tag) nostr.Event {
		t.Helper()
		event := nostr.Event{Kind: kind, CreatedAt: when, Content: content, Tags: tags}
		if err := event.Sign(key); err != nil {
			t.Fatal(err)
		}
		return event
	}
	key := nostr.GeneratePrivateKey()
	now := nostr.Now()
	d := nostr.Tag{"d", "first"}
	old := sign(key, 30023, now-1, "初稿", d)
	a := sign(key, 30023, now, "編集後\n本文", d)
	b := sign(key, 30023, now, "同じ秒の編集", d)
	if a.ID > b.ID {
		a, b = b, a
	}
	other := sign(key, 30023, now, "別の記事", nostr.Tag{"d", "second"})
	anotherAuthor := sign(nostr.GeneratePrivateKey(), 30023, now, "別の著者", d)
	note := sign(key, 1, now, "短文")
	deleted := sign(key, 1, now-1, "削除対象")
	deletion := sign(key, 5, now, "", nostr.Tag{"e", deleted.ID})
	var extra []nostr.Event
	want := map[string]bool{a.ID: true, other.ID: true, anotherAuthor.ID: true, note.ID: true}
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
	parser := nostr.NewMessageParser()
	read := func(t *testing.T, client *websocket.Conn) nostr.Envelope {
		t.Helper()
		_, data, err := client.Read(ctx)
		if err != nil {
			t.Fatal(err)
		}
		msg, err := parser.ParseMessage(string(data))
		if err != nil {
			t.Fatal(err)
		}
		return msg
	}

	t.Run("publish", func(t *testing.T) {
		client := start(t)
		publish := func(event nostr.Event, accepted bool) {
			t.Helper()
			send(t, client, "EVENT", event)
			msg := read(t, client)
			reply, ok := msg.(*nostr.OKEnvelope)
			if !ok || reply.OK != accepted || reply.EventID != event.ID {
				t.Errorf("publish %q: %v", event.Content, msg)
			}
		}
		for _, event := range []nostr.Event{old, other, anotherAuthor, b, a, note} {
			publish(event, true)
		}
		for _, event := range extra {
			publish(event, true)
		}
		publish(deleted, true)
		publish(deletion, true)
		publish(deleted, false)

		send(t, client, "REQ", "articles", nostr.Filter{Kinds: []int{30023}, LimitZero: true})
		if _, ok := read(t, client).(*nostr.EOSEEnvelope); !ok {
			t.Fatal("expected EOSE")
		}
		for _, event := range []nostr.Event{b, old, a} {
			publish(event, true)
		}

		send(t, client, "REQ", "live", nostr.Filter{Kinds: []int{20001}})
		if _, ok := read(t, client).(*nostr.EOSEEnvelope); !ok {
			t.Fatal("expected EOSE")
		}
		send(t, client, "EVENT", ephemeral)
		for range 2 {
			switch msg := read(t, client).(type) {
			case *nostr.OKEnvelope:
				if !msg.OK {
					t.Fatal(msg.Reason)
				}
			case *nostr.EventEnvelope:
				if msg.ID != ephemeral.ID {
					t.Fatal(msg)
				}
			default:
				t.Fatalf("unexpected response: %v", msg)
			}
		}
	})

	t.Run("reopen", func(t *testing.T) {
		client := start(t)
		send(t, client, "REQ", "saved", nostr.Filter{Kinds: []int{1, 30023, 20001}})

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

func TestConcurrentSubscriptions(t *testing.T) {
	relay := khatru.NewRelay()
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
	done := make(chan struct{})
	go func() {
		defer close(done)
		for ctx.Err() == nil {
			relay.BroadcastEvent(&nostr.Event{Kind: 1})
			time.Sleep(time.Microsecond)
		}
	}()
	defer func() { cancel(); <-done }()
	for i := range 50 {
		id := fmt.Sprint(i)
		if err := wsjson.Write(ctx, client, []any{"REQ", id, nostr.Filter{Kinds: []int{30023}}}); err != nil {
			t.Fatal(err)
		}
		if _, _, err := client.Read(ctx); err != nil {
			t.Fatal(err)
		}
		if err := wsjson.Write(ctx, client, []any{"CLOSE", id}); err != nil {
			t.Fatal(err)
		}
	}
}

func TestCloseWaitsForStorage(t *testing.T) {
	relay := khatru.NewRelay()
	entered, release := make(chan struct{}), make(chan struct{})
	relay.StoreEvent = append(relay.StoreEvent, func(context.Context, *nostr.Event) error {
		close(entered)
		<-release
		return nil
	})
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
	if err := event.Sign(nostr.GeneratePrivateKey()); err != nil {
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
