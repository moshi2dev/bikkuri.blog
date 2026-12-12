package main

import (
	"context"
	"fmt"
	"net"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/fiatjaf/eventstore/badger"
	"github.com/fiatjaf/khatru"
	"github.com/nbd-wtf/go-nostr"
)

func main() {
	logger := newLogger(os.Stdout, os.Getenv("APP_ENV"))
	if err := run(logger); err != nil {
		logger.Error("リレーが異常終了しました", "error", err)
		os.Exit(1)
	}
}

func run(logger Logger) error {
	db := &badger.BadgerBackend{Path: "./data"}
	if err := db.Init(); err != nil {
		return fmt.Errorf("Badger の初期化に失敗しました: %w", err)
	}
	defer db.Close()

	relay := newRelay(db)
	defer relay.Close()
	mux := http.NewServeMux()
	mux.Handle("/{$}", relay)
	server := &http.Server{
		Addr:              "127.0.0.1:8080",
		Handler:           mux,
		ReadHeaderTimeout: 5 * time.Second,
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	listener, err := net.Listen("tcp", server.Addr)
	if err != nil {
		return err
	}
	logger.Info("リレーの待ち受けを開始しました", "addr", listener.Addr().String())
	done := make(chan error, 1)
	go func() { done <- server.Serve(listener) }()
	select {
	case err := <-done:
		return err
	case <-ctx.Done():
		shutdown, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		if err := server.Shutdown(shutdown); err != nil {
			return err
		}
		logger.Info("リレーの待ち受けを終了しました")
		return nil
	}
}

func newRelay(db *badger.BadgerBackend) *khatru.Relay {
	relay := khatru.NewRelay()
	// Khatru は削除済みかどうかの確認時に tag[1] を参照するため、値のない d タグを先に拒否する。
	relay.RejectEvent = append(relay.RejectEvent, func(_ context.Context, event *nostr.Event) (bool, string) {
		for _, tag := range event.Tags {
			if len(tag) == 1 && tag[0] == "d" {
				return true, "invalid: missing d tag value"
			}
		}
		return false, ""
	})
	relay.StoreEvent = append(relay.StoreEvent, db.SaveEvent)
	relay.ReplaceEvent = append(relay.ReplaceEvent, db.ReplaceEvent)
	relay.QueryEvents = append(relay.QueryEvents, db.QueryEvents)
	relay.DeleteEvent = append(relay.DeleteEvent, db.DeleteEvent)
	return relay
}
