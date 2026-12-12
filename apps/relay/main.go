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
)

func main() {
	logger := newLogger(os.Stdout, os.Getenv("APP_ENV"))
	if err := run(logger); err != nil {
		logger.Error("リレーが異常終了しました", "error", err)
		os.Exit(1)
	}
}

func run(logger Logger) error {
	db, err := openStore("./data")
	if err != nil {
		return fmt.Errorf("Badger の初期化に失敗しました: %w", err)
	}
	defer db.Close()

	handler := newServer(newRelay(db, logger))
	defer handler.Close()
	mux := http.NewServeMux()
	mux.Handle("/{$}", handler)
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
