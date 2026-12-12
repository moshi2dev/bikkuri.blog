package main

import (
	"context"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/coder/websocket"
	"github.com/coder/websocket/wsjson"
	"github.com/fiatjaf/eventstore/badger"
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
		server := httptest.NewServer(newRelay(db))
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
		for _, event := range []nostr.Event{old, other, anotherAuthor, b, a, b, old, note} {
			send(t, client, "EVENT", event)
			reply, ok := read(t, client).(*nostr.OKEnvelope)
			if !ok || !reply.OK || reply.EventID != event.ID {
				t.Fatalf("publish %q: %v", event.Content, reply)
			}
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
		want := map[string]bool{a.ID: true, other.ID: true, anotherAuthor.ID: true, note.ID: true}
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
