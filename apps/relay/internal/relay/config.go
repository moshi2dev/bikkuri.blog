package relay

import (
	"cmp"
	"fmt"
	"net"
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

func DefaultConfig() Config {
	return Config{
		Addr:              "127.0.0.1:8080",
		DataDir:           "./data",
		OriginPatterns:    []string{"localhost:*", "127.0.0.1:*"},
		ReadHeaderTimeout: 5 * time.Second,
		WriteTimeout:      10 * time.Second,
		ShutdownTimeout:   5 * time.Second,
	}
}

// LoadConfig は空の環境変数には既定値を使います。
func LoadConfig(getenv func(string) string) (Config, error) {
	cfg := DefaultConfig()
	cfg.AppEnv = getenv("APP_ENV")
	cfg.Addr = cmp.Or(getenv("RELAY_ADDR"), cfg.Addr)
	if _, _, err := net.SplitHostPort(cfg.Addr); err != nil {
		return Config{}, fmt.Errorf("RELAY_ADDR: %w", err)
	}
	cfg.DataDir = cmp.Or(getenv("RELAY_DATA_DIR"), cfg.DataDir)
	if raw := getenv("RELAY_ORIGIN_PATTERNS"); raw != "" {
		cfg.OriginPatterns = strings.Split(raw, ",")
		for i, pattern := range cfg.OriginPatterns {
			pattern = strings.TrimSpace(pattern)
			if _, err := path.Match(pattern, ""); err != nil || pattern == "" || strings.Contains(pattern, "/") {
				return Config{}, fmt.Errorf("RELAY_ORIGIN_PATTERNS: ホストのパターンが不正です: %q", pattern)
			}
			cfg.OriginPatterns[i] = pattern
		}
	}

	for _, field := range []struct {
		key   string
		value *time.Duration
	}{
		{"RELAY_READ_HEADER_TIMEOUT", &cfg.ReadHeaderTimeout},
		{"RELAY_WRITE_TIMEOUT", &cfg.WriteTimeout},
		{"RELAY_SHUTDOWN_TIMEOUT", &cfg.ShutdownTimeout},
	} {
		raw := getenv(field.key)
		if raw == "" {
			continue
		}
		d, err := time.ParseDuration(raw)
		if err != nil || d <= 0 {
			return Config{}, fmt.Errorf("%s: 単位付きの正の時間を指定してください: %q", field.key, raw)
		}
		*field.value = d
	}
	return cfg, nil
}
