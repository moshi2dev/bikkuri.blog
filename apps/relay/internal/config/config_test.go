package config

import (
	"reflect"
	"strings"
	"testing"
	"time"
)

func clearConfigEnv(t *testing.T) {
	t.Helper()
	for _, key := range []string{
		"APP_ENV", "RELAY_ADDR", "RELAY_DATA_DIR", "RELAY_ORIGIN_PATTERNS",
		"RELAY_READ_HEADER_TIMEOUT", "RELAY_WRITE_TIMEOUT", "RELAY_SHUTDOWN_TIMEOUT",
	} {
		t.Setenv(key, "")
	}
}

func TestLoad(t *testing.T) {
	clearConfigEnv(t)

	t.Run("環境変数が空ならすべての既定値を使う", func(t *testing.T) {
		got, err := Load()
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
	})

	t.Run("環境変数で全項目を上書きし、許可ホストの前後の空白を除く", func(t *testing.T) {
		t.Setenv("APP_ENV", "production")
		t.Setenv("RELAY_ADDR", "127.0.0.1:9090")
		t.Setenv("RELAY_DATA_DIR", "./testdata")
		t.Setenv("RELAY_ORIGIN_PATTERNS", " example.org , localhost:3000 ")
		t.Setenv("RELAY_READ_HEADER_TIMEOUT", "500ms")
		t.Setenv("RELAY_WRITE_TIMEOUT", "2s")
		t.Setenv("RELAY_SHUTDOWN_TIMEOUT", "1m")
		got, err := Load()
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
	})

	t.Run("指定した項目だけを上書きし、ほかの既定値を保つ", func(t *testing.T) {
		t.Setenv("RELAY_DATA_DIR", "./custom")
		t.Setenv("RELAY_WRITE_TIMEOUT", "250ms")

		got, err := Load()
		if err != nil {
			t.Fatal(err)
		}
		want := Default()
		want.DataDir = "./custom"
		want.WriteTimeout = 250 * time.Millisecond
		if !reflect.DeepEqual(got, want) {
			t.Fatalf("got %+v, want %+v", got, want)
		}
	})
}

func TestLoadInvalid(t *testing.T) {
	clearConfigEnv(t)
	for _, tc := range []struct{ name, key, value string }{
		{"待ち受け先にポートがない場合は拒否する", "RELAY_ADDR", "localhost"},
		{"許可ホストの一覧に空の要素があれば拒否する", "RELAY_ORIGIN_PATTERNS", "localhost:3000,"},
		{"許可ホストのパターンで角括弧が閉じていなければ拒否する", "RELAY_ORIGIN_PATTERNS", "["},
		{"許可ホストにスキームが含まれていれば拒否する", "RELAY_ORIGIN_PATTERNS", "https://example.org"},
		{"ヘッダー読み取り時間に単位がなければ拒否する", "RELAY_READ_HEADER_TIMEOUT", "5"},
		{"書き込み時間がゼロなら拒否する", "RELAY_WRITE_TIMEOUT", "0s"},
		{"終了待ち時間が負なら拒否する", "RELAY_SHUTDOWN_TIMEOUT", "-1s"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Setenv(tc.key, tc.value)
			_, err := Load()
			if err == nil || !strings.Contains(err.Error(), tc.key) {
				t.Errorf("expected error containing %s, got %v", tc.key, err)
			}
		})
	}
}
