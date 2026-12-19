package relay

import (
	"context"
	"encoding/json"
	"net/http"
	"sync"
	"time"

	"fiatjaf.com/nostr"
	"github.com/coder/websocket"
	"github.com/coder/websocket/wsjson"

	"github.com/moshi2dev/bikkuri.blog/apps/relay/internal/config"
)

const maxMessageSize = 512000

type server struct {
	cfg     config.Config
	relay   *relay
	ctx     context.Context
	stop    context.CancelFunc
	gate    sync.Mutex
	clients sync.WaitGroup
}

func newServer(core *relay, cfg config.Config) *server {
	ctx, stop := context.WithCancel(context.Background())
	return &server{
		ctx: ctx, stop: stop, relay: core, cfg: cfg,
	}
}

func (s *server) Close() {
	s.gate.Lock()
	s.stop()
	s.gate.Unlock()
	s.clients.Wait()
}

func (s *server) ServeHTTP(w http.ResponseWriter, req *http.Request) {
	if req.Method == http.MethodOptions {
		setNIP11CORSHeaders(w)
		w.WriteHeader(http.StatusNoContent)
		return
	}
	// NIP-11: WebSocket と同じ URL で Accept ヘッダーに応じてリレー情報を返す
	if req.Header.Get("Accept") == "application/nostr+json" {
		w.Header().Set("Content-Type", "application/nostr+json")
		setNIP11CORSHeaders(w)
		json.NewEncoder(w).Encode(map[string]any{
			"name":           "びっくりブログ",
			"supported_nips": []int{1, 9, 11, 23, 40},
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

	conn, err := websocket.Accept(w, req, &websocket.AcceptOptions{OriginPatterns: s.cfg.OriginPatterns})
	if err != nil {
		return
	}
	conn.SetReadLimit(maxMessageSize)
	ctx, cancel := context.WithCancel(s.ctx)
	c := &session{out: make(chan []any, 1024), cancel: cancel}
	done := make(chan struct{})
	go func() {
		defer close(done)
		c.write(ctx, conn, s.cfg.WriteTimeout)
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

func setNIP11CORSHeaders(w http.ResponseWriter) {
	w.Header().Set("Access-Control-Allow-Origin", "*")
	w.Header().Set("Access-Control-Allow-Headers", "*")
	w.Header().Set("Access-Control-Allow-Methods", "GET, OPTIONS")
}

func (c *session) write(ctx context.Context, conn *websocket.Conn, writeTimeout time.Duration) {
	defer conn.CloseNow()
	defer c.cancel()
	for {
		select {
		case <-ctx.Done():
			return
		case msg := <-c.out:
			timeout, stop := context.WithTimeout(ctx, writeTimeout)
			err := wsjson.Write(timeout, conn, msg)
			stop()
			if err != nil {
				return
			}
		}
	}
}
