package relay

import (
	"reflect"
	"strings"
	"testing"
	"time"
)

func TestLoadConfigDefaults(t *testing.T) {
	got, err := LoadConfig(func(string) string { return "" })
	if err != nil {
		t.Fatal(err)
	}
	want := Config{
		Addr: "127.0.0.1:8080", DataDir: "./data",
		OriginPatterns:    []string{"localhost:*", "127.0.0.1:*"},
		ReadHeaderTimeout: 5 * time.Second, WriteTimeout: 10 * time.Second, ShutdownTimeout: 5 * time.Second,
	}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("got %+v, want %+v", got, want)
	}
}

func TestLoadConfigOverrides(t *testing.T) {
	env := map[string]string{
		"APP_ENV":                   "production",
		"RELAY_ADDR":                "127.0.0.1:9090",
		"RELAY_DATA_DIR":            "./testdata",
		"RELAY_ORIGIN_PATTERNS":     "example.org, localhost:3000",
		"RELAY_READ_HEADER_TIMEOUT": "500ms",
		"RELAY_WRITE_TIMEOUT":       "2s",
		"RELAY_SHUTDOWN_TIMEOUT":    "1m",
	}
	got, err := LoadConfig(func(key string) string { return env[key] })
	if err != nil {
		t.Fatal(err)
	}
	want := Config{
		AppEnv: "production", Addr: "127.0.0.1:9090", DataDir: "./testdata",
		OriginPatterns:    []string{"example.org", "localhost:3000"},
		ReadHeaderTimeout: 500 * time.Millisecond, WriteTimeout: 2 * time.Second, ShutdownTimeout: time.Minute,
	}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("got %+v, want %+v", got, want)
	}
}

func TestLoadConfigInvalid(t *testing.T) {
	for _, tc := range []struct{ key, value string }{
		{"RELAY_ADDR", "localhost"},
		{"RELAY_ORIGIN_PATTERNS", "localhost:3000,"},
		{"RELAY_ORIGIN_PATTERNS", "["},
		{"RELAY_ORIGIN_PATTERNS", "https://example.org"},
		{"RELAY_READ_HEADER_TIMEOUT", "5"},
		{"RELAY_WRITE_TIMEOUT", "0s"},
		{"RELAY_SHUTDOWN_TIMEOUT", "-1s"},
	} {
		_, err := LoadConfig(func(key string) string {
			if key == tc.key {
				return tc.value
			}
			return ""
		})
		if err == nil || !strings.Contains(err.Error(), tc.key) {
			t.Errorf("%s=%q: got %v", tc.key, tc.value, err)
		}
	}
}
