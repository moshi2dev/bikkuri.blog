package relay

import (
	"bytes"
	"encoding/json"
	"strings"
	"testing"
)

func TestLogger(t *testing.T) {
	t.Run("環境を指定しない場合はテキスト形式でログを出力する", func(t *testing.T) {
		var out bytes.Buffer
		NewLogger(&out, "").Info("起動", "addr", "127.0.0.1:8080")
		if !strings.Contains(out.String(), "level=INFO msg=起動 addr=127.0.0.1:8080") {
			t.Fatalf("unexpected text log: %s", out.String())
		}
	})

	t.Run("本番環境では JSON 形式でログを出力する", func(t *testing.T) {
		var out bytes.Buffer
		NewLogger(&out, "production").Error("失敗", "error", "listen")
		var record map[string]string
		if err := json.Unmarshal(out.Bytes(), &record); err != nil {
			t.Fatal(err)
		}
		if record["level"] != "ERROR" || record["msg"] != "失敗" || record["error"] != "listen" {
			t.Fatalf("unexpected JSON log: %v", record)
		}
	})
}
