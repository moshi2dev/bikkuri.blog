use super::Track;
use futures_util::future::{BoxFuture, FutureExt, Shared};
use std::{collections::VecDeque, future::Future, sync::Mutex};

// 記事キャッシュと同じ件数に抑え、記事本文も選曲結果もディスクには残さない。
const LIMIT: usize = 12;

#[derive(PartialEq, Eq)]
pub(super) struct Key {
    pub owner: String,
    pub osu_id: u64,
    pub model: String,
    pub article: String,
}

type Selection = Shared<BoxFuture<'static, Result<Vec<Track>, String>>>;

#[derive(Default)]
pub(crate) struct PlaylistCache(Mutex<VecDeque<(Key, Selection)>>);

impl PlaylistCache {
    pub(super) async fn select(
        &self,
        key: Key,
        generate: impl Future<Output = Result<Vec<Track>, String>> + Send + 'static,
    ) -> Result<Vec<Track>, String> {
        // 同じ記事の選曲中に画面を開き直しても、進行中の処理を共有する。
        let selection = {
            let mut entries = self.0.lock().map_err(|_| "PLAYBACK_STATE_FAILED")?;
            let selection = entries
                .iter()
                .position(|(existing, _)| existing == &key)
                .and_then(|index| entries.remove(index))
                .map(|(_, selection)| selection)
                .unwrap_or_else(|| generate.boxed().shared());
            entries.push_front((key, selection.clone()));
            entries.truncate(LIMIT);
            selection
        };
        let result = selection.clone().await;
        if result.is_err() {
            self.0
                .lock()
                .map_err(|_| "PLAYBACK_STATE_FAILED")?
                .retain(|(_, entry)| !entry.ptr_eq(&selection));
        }
        result
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use futures_util::{pin_mut, poll};
    use std::{future::poll_fn, task::Poll};

    fn key() -> Key {
        Key {
            owner: "user".into(),
            osu_id: 1,
            model: "model".into(),
            article: "記事".into(),
        }
    }

    async fn generate(id: u64) -> Result<Vec<Track>, String> {
        Ok(vec![Track {
            id,
            title: "曲".into(),
            artist: "歌手".into(),
            cover: None,
        }])
    }

    #[test]
    fn shares_in_flight_and_completed_selections() {
        tauri::async_runtime::block_on(async {
            let cache = PlaylistCache::default();
            let first = cache.select(key(), async {
                let mut started = false;
                poll_fn(|cx| {
                    if started {
                        return Poll::Ready(());
                    }
                    started = true;
                    cx.waker().wake_by_ref();
                    Poll::Pending
                })
                .await;
                generate(1).await
            });
            pin_mut!(first);
            // 最初の呼び出しを進め、選曲が終わる前に別の画面から再要求する。
            assert!(poll!(&mut first).is_pending());
            assert_eq!(cache.select(key(), generate(2)).await.unwrap()[0].id, 1);
            assert_eq!(first.await.unwrap()[0].id, 1);
            assert_eq!(cache.select(key(), generate(3)).await.unwrap()[0].id, 1);
        });
    }

    #[test]
    fn retries_failed_selection_and_separates_inputs_and_accounts() {
        tauri::async_runtime::block_on(async {
            let cache = PlaylistCache::default();
            assert!(cache
                .select(key(), async { Err("failed".into()) })
                .await
                .is_err());
            assert_eq!(cache.select(key(), generate(1)).await.unwrap()[0].id, 1);
            for other in [
                Key {
                    owner: "other".into(),
                    ..key()
                },
                Key { osu_id: 2, ..key() },
                Key {
                    model: "other".into(),
                    ..key()
                },
                Key {
                    article: "別の記事".into(),
                    ..key()
                },
            ] {
                assert_eq!(cache.select(other, generate(2)).await.unwrap()[0].id, 2);
            }
        });
    }

    #[test]
    fn evicts_least_recently_used_selection() {
        tauri::async_runtime::block_on(async {
            let cache = PlaylistCache::default();
            let article = |i: usize| Key {
                article: i.to_string(),
                ..key()
            };
            for i in 0..LIMIT {
                cache.select(article(i), generate(1)).await.unwrap();
            }
            cache.select(article(0), generate(2)).await.unwrap();
            cache.select(article(LIMIT), generate(2)).await.unwrap();
            assert_eq!(
                cache.select(article(0), generate(3)).await.unwrap()[0].id,
                1
            );
            assert_eq!(
                cache.select(article(1), generate(3)).await.unwrap()[0].id,
                3
            );
        });
    }
}
