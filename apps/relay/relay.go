package main

import (
	"context"
	"errors"
	"slices"
	"sync"

	"fiatjaf.com/nostr"
	"fiatjaf.com/nostr/nip70"
)

type session struct {
	out    chan []any
	cancel context.CancelFunc
}

// 遅い接続への送信待ちでほかの購読者を止めない。
func (c *session) send(fields ...any) {
	select {
	case c.out <- fields:
	default:
		c.cancel()
	}
}

type subscription struct {
	client *session
	id     string
}

type relay struct {
	store Repository
	log   Logger
	// 履歴取得から購読登録までの間に投稿が抜けないよう、保存と配信も同じ順序で処理する。
	mu            sync.Mutex
	subscriptions map[subscription][]nostr.Filter
}

func newRelay(store Repository, log Logger) *relay {
	return &relay{store: store, log: log, subscriptions: make(map[subscription][]nostr.Filter)}
}

func (r *relay) remove(c *session) {
	r.mu.Lock()
	defer r.mu.Unlock()
	for sub := range r.subscriptions {
		if sub.client == c {
			delete(r.subscriptions, sub)
		}
	}
}

func (r *relay) handle(ctx context.Context, c *session, msg nostr.Envelope) {
	switch m := msg.(type) {
	case *nostr.EventEnvelope:
		if m.SubscriptionID != nil {
			c.send("NOTICE", "expected EVENT without subscription id")
			return
		}
		ok, reason := r.publish(ctx, m.Event)
		c.send("OK", m.ID.Hex(), ok, reason)
	case *nostr.ReqEnvelope:
		r.subscribe(ctx, subscription{c, m.SubscriptionID}, m.Filters)
	case *nostr.CloseEnvelope:
		r.mu.Lock()
		delete(r.subscriptions, subscription{c, string(*m)})
		r.mu.Unlock()
	default:
		c.send("NOTICE", "unsupported message")
	}
}

func (r *relay) subscribe(ctx context.Context, sub subscription, filters []nostr.Filter) {
	r.mu.Lock()
	defer r.mu.Unlock()
	delete(r.subscriptions, sub)
	if sub.id == "" || len(sub.id) > 64 {
		sub.client.send("CLOSED", sub.id, "invalid: subscription id")
		return
	}
	for _, f := range filters {
		if f.Search != "" {
			sub.client.send("CLOSED", sub.id, "unsupported: search")
			return
		}
	}
	events, err := r.store.Query(ctx, filters)
	if err != nil {
		r.log.Error("投稿の取得に失敗しました", "error", err)
		sub.client.send("CLOSED", sub.id, "error: query failed")
		return
	}
	for _, e := range events {
		sub.client.send("EVENT", sub.id, e)
	}
	sub.client.send("EOSE", sub.id)
	r.subscriptions[sub] = filters
}

func (r *relay) publish(ctx context.Context, e nostr.Event) (bool, string) {
	if !e.CheckID() || !e.VerifySignature() {
		return false, "invalid: id or signature"
	}
	if nip70.IsProtected(e) || nip70.HasEmbeddedProtected(e) {
		return false, "blocked: protected event"
	}
	if expired(e, nostr.Now()) {
		return false, "invalid: expired event"
	}
	for _, tag := range e.Tags {
		if len(tag) == 1 && tag[0] == "d" {
			return false, "invalid: missing d tag value"
		}
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	if !e.Kind.IsEphemeral() {
		err := r.store.Save(ctx, e)
		switch {
		case errors.Is(err, errDuplicate):
			return true, err.Error()
		case errors.Is(err, errDeleted):
			return false, err.Error()
		case err != nil:
			r.log.Error("投稿の保存に失敗しました", "error", err)
			return false, "error: storage failed"
		}
	}
	delivered := false
	for sub, filters := range r.subscriptions {
		if slices.ContainsFunc(filters, func(f nostr.Filter) bool { return f.Matches(e) }) {
			sub.client.send("EVENT", sub.id, e)
			delivered = true
		}
	}
	if e.Kind.IsEphemeral() && !delivered {
		return false, "mute: no listeners"
	}
	return true, ""
}
