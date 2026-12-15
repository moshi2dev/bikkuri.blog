package relay

import (
	"testing"

	"fiatjaf.com/nostr"
)

func TestArticleDeletionByAddress(t *testing.T) {
	article := nostr.Event{
		ID: nostr.ID{1}, PubKey: nostr.PubKey{1}, Kind: 30023,
		CreatedAt: 10, Tags: nostr.Tags{{"d", "post"}},
	}
	request := nostr.Event{
		ID: nostr.ID{2}, PubKey: article.PubKey, Kind: nostr.KindDeletion,
		CreatedAt: 10, Tags: nostr.Tags{{"a", "30023:" + article.PubKey.Hex() + ":post"}},
	}

	if remove, err := reconcileEvents(article, request, 10); !remove || err != nil {
		t.Fatalf("author deletion: remove=%v err=%v", remove, err)
	}
	if remove, err := reconcileEvents(request, article, 10); remove || err != errDeleted {
		t.Fatalf("replay: remove=%v err=%v", remove, err)
	}
	other := request
	other.PubKey = nostr.PubKey{2}
	if remove, err := reconcileEvents(article, other, 10); remove || err != nil {
		t.Fatalf("other author: remove=%v err=%v", remove, err)
	}
	article.CreatedAt++
	article.ID = nostr.ID{3}
	if remove, err := reconcileEvents(request, article, 11); remove || err != nil {
		t.Fatalf("newer article: remove=%v err=%v", remove, err)
	}
}
