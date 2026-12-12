package main

import (
	"context"
	"encoding/json"
	"net/http"
	"sync"
	"time"

	"fiatjaf.com/nostr"
	"github.com/coder/websocket"
	"github.com/coder/websocket/wsjson"
)

const maxMessageSize = 512000

type server struct {
	relay   *relay
	ctx     context.Context
	stop    context.CancelFunc
	gate    sync.Mutex
	clients sync.WaitGroup
}

func newServer(store Repository, log Logger) *server {
	ctx, stop := context.WithCancel(context.Background())
	return &server{
		ctx: ctx, stop: stop,
		relay: &relay{store: store, log: log, subscriptions: make(map[subscription][]nostr.Filter)},
	}
}

func (s *server) Close() {
	s.gate.Lock()
	s.stop()
	s.gate.Unlock()
	s.clients.Wait()
}

type session struct {
	out    chan []any
	cancel context.CancelFunc
}

// 遅い接続への送信待ちでほかの購読者を止めない。
func (c *session) send(fields ...any) {
	select {
	case c.out <- fields:
	default:
		c.cancel()
	}
}

func (s *server) ServeHTTP(w http.ResponseWriter, req *http.Request) {
	if req.Header.Get("Accept") == "application/nostr+json" {
		w.Header().Set("Content-Type", "application/nostr+json")
		w.Header().Set("Access-Control-Allow-Origin", "*")
		json.NewEncoder(w).Encode(map[string]any{
			"name":           "びっくりブログ",
			"supported_nips": []int{1, 9, 11, 23},
			"limitation":     map[string]int{"max_message_length": maxMessageSize, "max_limit": maxResults},
		})
		return
	}
	s.gate.Lock()
	if s.ctx.Err() != nil {
		s.gate.Unlock()
		http.Error(w, "closing", http.StatusServiceUnavailable)
		return
	}
	s.clients.Add(1)
	s.gate.Unlock()
	defer s.clients.Done()

	conn, err := websocket.Accept(w, req, &websocket.AcceptOptions{OriginPatterns: []string{"localhost:*", "127.0.0.1:*"}})
	if err != nil {
		return
	}
	conn.SetReadLimit(maxMessageSize)
	ctx, cancel := context.WithCancel(s.ctx)
	c := &session{out: make(chan []any, 1024), cancel: cancel}
	done := make(chan struct{})
	go func() {
		defer close(done)
		c.write(ctx, conn)
	}()
	defer func() {
		cancel()
		<-done
		s.relay.remove(c)
	}()
	for ctx.Err() == nil {
		typ, data, err := conn.Read(ctx)
		if err != nil {
			return
		}
		if typ != websocket.MessageText || !json.Valid(data) {
			c.send("NOTICE", "invalid JSON message")
			continue
		}
		msg, err := nostr.ParseMessage(string(data))
		if err != nil {
			c.send("NOTICE", "invalid message")
			continue
		}
		s.relay.handle(ctx, c, msg)
	}
}

func (c *session) write(ctx context.Context, conn *websocket.Conn) {
	defer conn.CloseNow()
	defer c.cancel()
	for {
		select {
		case <-ctx.Done():
			return
		case msg := <-c.out:
			timeout, stop := context.WithTimeout(ctx, 10*time.Second)
			err := wsjson.Write(timeout, conn, msg)
			stop()
			if err != nil {
				return
			}
		}
	}
}
