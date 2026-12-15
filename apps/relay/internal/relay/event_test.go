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

	t.Run("著者がアドレスで指定した記事を削除する", func(t *testing.T) {
		if remove, err := reconcileEvents(article, request, 10); !remove || err != nil {
			t.Fatalf("author deletion: remove=%v err=%v", remove, err)
		}
	})

	t.Run("削除済みの記事の再投稿を拒否する", func(t *testing.T) {
		if remove, err := reconcileEvents(request, article, 10); remove || err != errDeleted {
			t.Fatalf("replay: remove=%v err=%v", remove, err)
		}
	})

	t.Run("別の著者からの削除要求では記事を削除しない", func(t *testing.T) {
		other := request
		other.PubKey = nostr.PubKey{2}
		if remove, err := reconcileEvents(article, other, 10); remove || err != nil {
			t.Fatalf("other author: remove=%v err=%v", remove, err)
		}
	})

	t.Run("削除要求より新しい同一アドレスの記事を受け付ける", func(t *testing.T) {
		newer := article
		newer.CreatedAt++
		newer.ID = nostr.ID{3}
		if remove, err := reconcileEvents(request, newer, 11); remove || err != nil {
			t.Fatalf("newer article: remove=%v err=%v", remove, err)
		}
	})
}
