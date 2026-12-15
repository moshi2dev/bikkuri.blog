package main

import (
	"context"
	"fmt"
	"os"
	"os/signal"
	"syscall"

	"github.com/moshi2dev/bikkuri.blog/apps/relay/internal/config"
	"github.com/moshi2dev/bikkuri.blog/apps/relay/internal/relay"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	logger := relay.NewLogger(os.Stdout, cfg.AppEnv)
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	if err := relay.Run(ctx, cfg, logger); err != nil {
		logger.Error("リレーが異常終了しました", "error", err)
		os.Exit(1)
	}
}
