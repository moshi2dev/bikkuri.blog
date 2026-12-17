package config

import (
	"cmp"
	"fmt"
	"net"
	"os"
	"path"
	"strings"
	"time"
)

type Config struct {
	AppEnv            string
	Addr              string
	DataDir           string
	OriginPatterns    []string
	ReadHeaderTimeout time.Duration
	WriteTimeout      time.Duration
	ShutdownTimeout   time.Duration
}

func Default() Config {
	return Config{
		Addr:              "127.0.0.1:8080",
		DataDir:           "./data",
		OriginPatterns:    []string{"localhost:*", "127.0.0.1:*"},
		ReadHeaderTimeout: 5 * time.Second,
		WriteTimeout:      10 * time.Second,
		ShutdownTimeout:   5 * time.Second,
	}
}

// Load は環境変数から設定を読み込み、未設定または空文字の場合は既定値を使います。
func Load() (Config, error) {
	cfg := Default()
	cfg.AppEnv = envOrDefault("APP_ENV", cfg.AppEnv)
	cfg.Addr = envOrDefault("RELAY_ADDR", cfg.Addr)
	cfg.DataDir = envOrDefault("RELAY_DATA_DIR", cfg.DataDir)

	if err := validateAddr(cfg.Addr); err != nil {
		return Config{}, err
	}

	var err error
	cfg.OriginPatterns, err = loadOriginPatterns(cfg.OriginPatterns)
	if err != nil {
		return Config{}, err
	}

	cfg.ReadHeaderTimeout, err = loadTimeout("RELAY_READ_HEADER_TIMEOUT", cfg.ReadHeaderTimeout)
	if err != nil {
		return Config{}, err
	}
	cfg.WriteTimeout, err = loadTimeout("RELAY_WRITE_TIMEOUT", cfg.WriteTimeout)
	if err != nil {
		return Config{}, err
	}
	cfg.ShutdownTimeout, err = loadTimeout("RELAY_SHUTDOWN_TIMEOUT", cfg.ShutdownTimeout)
	if err != nil {
		return Config{}, err
	}
	return cfg, nil
}

func envOrDefault(key, fallback string) string {
	return cmp.Or(os.Getenv(key), fallback)
}

func validateAddr(addr string) error {
	if _, _, err := net.SplitHostPort(addr); err != nil {
		return fmt.Errorf("RELAY_ADDR: %w", err)
	}
	return nil
}

func loadOriginPatterns(fallback []string) ([]string, error) {
	raw := os.Getenv("RELAY_ORIGIN_PATTERNS")
	if raw == "" {
		return fallback, nil
	}
	patterns := strings.Split(raw, ",")
	for i, pattern := range patterns {
		pattern = strings.TrimSpace(pattern)
		if _, err := path.Match(pattern, ""); err != nil || pattern == "" || strings.Contains(pattern, "/") {
			return nil, fmt.Errorf("RELAY_ORIGIN_PATTERNS: ホストのパターンが不正です: %q", pattern)
		}
		patterns[i] = pattern
	}
	return patterns, nil
}

func loadTimeout(key string, fallback time.Duration) (time.Duration, error) {
	raw := os.Getenv(key)
	if raw == "" {
		return fallback, nil
	}
	d, err := time.ParseDuration(raw)
	if err != nil || d <= 0 {
		return 0, fmt.Errorf("%s: 単位付きの正の時間を指定してください: %q", key, raw)
	}
	return d, nil
}
