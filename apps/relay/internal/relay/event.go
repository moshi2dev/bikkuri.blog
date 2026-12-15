package relay

import (
	"errors"
	"fmt"

	"fiatjaf.com/nostr"
	"fiatjaf.com/nostr/nip40"
	"fiatjaf.com/nostr/nip70"
)

func validateEvent(e nostr.Event, now nostr.Timestamp) error {
	// NIP-01: イベントの内容から ID を再計算し、著者の公開鍵で署名を検証する
	if !e.CheckID() || !e.VerifySignature() {
		return errors.New("invalid: id or signature")
	}
	// NIP-70: 著者の接続認証を行わないため、保護された投稿とそれを埋め込んだリポストを拒否する
	if nip70.IsProtected(e) || nip70.HasEmbeddedProtected(e) {
		return errors.New("blocked: protected event")
	}
	if expired(e, now) {
		return errors.New("invalid: expired event")
	}
	for _, tag := range e.Tags {
		if len(tag) == 1 && tag[0] == "d" {
			return errors.New("invalid: missing d tag value")
		}
	}
	return nil
}

// 新しい投稿を受け付けるときに、既存の投稿を削除するか、保存自体を拒否するかを決める
func reconcileEvents(old, incoming nostr.Event, now nostr.Timestamp) (removeOld bool, err error) {
	switch {
	case expired(old, now):
		return true, nil
	case old.ID == incoming.ID:
		return false, errDuplicate
	case deletes(old, incoming):
		return false, errDeleted
	case deletes(incoming, old):
		return true, nil
	case sameAddress(old, incoming):
		// NIP-01: 最新版を残し、作成時刻が同じ場合は ID が辞書順で小さい方を優先する
		if !nostr.IsOlder(old, incoming) {
			return false, errDuplicate
		}
		return true, nil
	default:
		return false, nil
	}
}

// NIP-40: expiration の時刻に達した投稿は受け付けず、購読結果からも除外する
func expired(e nostr.Event, now nostr.Timestamp) bool {
	until := nip40.GetExpiration(e.Tags)
	return until >= 0 && until <= now
}

// NIP-01: 置換可能なイベントは著者と kind で識別し、アドレス指定可能なイベントは d タグも照合する
func sameAddress(a, b nostr.Event) bool {
	if a.PubKey != b.PubKey || a.Kind != b.Kind {
		return false
	}
	return a.Kind.IsReplaceable() || (a.Kind.IsAddressable() && a.Tags.GetD() == b.Tags.GetD())
}

// NIP-09: 削除リクエストと対象の投稿の公開鍵が一致する場合だけ削除を認める
func deletes(request, target nostr.Event) bool {
	if request.Kind != nostr.KindDeletion || request.PubKey != target.PubKey || target.Kind == nostr.KindDeletion {
		return false
	}
	if request.Tags.ContainsAny("e", []string{target.ID.Hex()}) {
		return true
	}
	// NIP-09: a タグによる削除はリクエストの作成時刻以前の版に限る
	if target.CreatedAt > request.CreatedAt || !(target.Kind.IsAddressable() || target.Kind.IsReplaceable()) {
		return false
	}
	var d string
	if target.Kind.IsAddressable() {
		d = target.Tags.GetD()
	}
	addr := fmt.Sprintf("%d:%s:%s", target.Kind, target.PubKey.Hex(), d)
	return request.Tags.ContainsAny("a", []string{addr})
}
