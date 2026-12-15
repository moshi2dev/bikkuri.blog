package main

import (
	"context"
	"os"
	"os/signal"
	"syscall"

	"github.com/moshi2dev/bikkuri.blog/apps/relay/internal/relay"
)

func main() {
	logger := relay.NewLogger(os.Stdout, os.Getenv("APP_ENV"))
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	if err := relay.Run(ctx, logger); err != nil {
		logger.Error("リレーが異常終了しました", "error", err)
		os.Exit(1)
	}
}
