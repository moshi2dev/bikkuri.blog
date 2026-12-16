use std::{
    collections::HashMap,
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc, Mutex,
    },
    time::{Duration, Instant},
};
use tokio::sync::Notify;

#[derive(Clone, Default)]
pub(crate) struct PlaybackState(Arc<Mutex<HashMap<String, PlaybackJob>>>);

#[derive(Clone)]
struct PlaybackJob {
    phase: Phase,
    expires_at: Instant,
    tracks: Vec<crate::playlist::Track>,
    cancellation: Arc<GenerationCancellation>,
}

pub(crate) struct GenerationCancellation {
    cancelled: AtomicBool,
    notify: Notify,
}

impl GenerationCancellation {
    fn new() -> Self {
        Self {
            cancelled: AtomicBool::new(false),
            notify: Notify::new(),
        }
    }

    pub(crate) fn is_cancelled(&self) -> bool {
        self.cancelled.load(Ordering::Acquire)
    }

    pub(crate) async fn cancelled(&self) {
        loop {
            let notified = self.notify.notified();
            if self.is_cancelled() {
                return;
            }
            notified.await;
        }
    }

    fn cancel(&self) {
        self.cancelled.store(true, Ordering::Release);
        self.notify.notify_one();
    }
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Phase {
    Generating,
    Ready,
    Selecting,
    Selected,
}

impl PlaybackState {
    pub(crate) fn begin(&self, id: &str) -> Result<(), String> {
        let mut jobs = self
            .0
            .lock()
            .map_err(|_| "PLAYBACK_STATE_FAILED".to_owned())?;
        jobs.retain(|_, job| job.expires_at > Instant::now());
        if id.is_empty() || id.len() > 128 || jobs.contains_key(id) {
            return Err("GENERATION_IN_PROGRESS".to_owned());
        }
        if jobs.len() >= 256 {
            if let Some(oldest) = jobs
                .iter()
                .min_by_key(|(_, job)| job.expires_at)
                .map(|(id, _)| id.clone())
            {
                jobs.remove(&oldest);
            }
        }
        jobs.insert(
            id.to_owned(),
            PlaybackJob {
                phase: Phase::Generating,
                expires_at: Instant::now() + Duration::from_secs(900),
                tracks: Vec::new(),
                cancellation: Arc::new(GenerationCancellation::new()),
            },
        );
        Ok(())
    }

    pub(crate) fn ready(&self, id: &str) -> Result<(), String> {
        let mut jobs = self
            .0
            .lock()
            .map_err(|_| "PLAYBACK_STATE_FAILED".to_owned())?;
        let job = jobs
            .get_mut(id)
            .ok_or_else(|| "ARTICLE_NOT_FOUND".to_owned())?;
        job.phase = Phase::Ready;
        Ok(())
    }

    pub(crate) fn abandon(&self, id: &str) {
        if let Ok(mut jobs) = self.0.lock() {
            if jobs
                .get(id)
                .is_some_and(|job| job.phase == Phase::Generating)
            {
                jobs.remove(id);
            }
        }
    }

    pub(crate) fn cancel_generation(&self, id: &str) -> Result<(), String> {
        let jobs = self
            .0
            .lock()
            .map_err(|_| "PLAYBACK_STATE_FAILED".to_owned())?;
        let job = jobs
            .get(id)
            .filter(|job| job.expires_at > Instant::now() && job.phase == Phase::Generating)
            .ok_or_else(|| "ARTICLE_NOT_GENERATING".to_owned())?;
        job.cancellation.cancel();
        Ok(())
    }

    pub(crate) fn cancellation(&self, id: &str) -> Result<Arc<GenerationCancellation>, String> {
        let jobs = self
            .0
            .lock()
            .map_err(|_| "PLAYBACK_STATE_FAILED".to_owned())?;
        jobs.get(id)
            .filter(|job| job.phase == Phase::Generating)
            .map(|job| job.cancellation.clone())
            .ok_or_else(|| "ARTICLE_NOT_GENERATING".to_owned())
    }

    pub(crate) fn select(&self, id: &str) -> Result<(), String> {
        let mut jobs = self
            .0
            .lock()
            .map_err(|_| "PLAYBACK_STATE_FAILED".to_owned())?;
        let job = jobs
            .get_mut(id)
            .filter(|job| job.expires_at > Instant::now())
            .ok_or_else(|| "ARTICLE_NOT_FOUND".to_owned())?;
        if job.phase == Phase::Selecting {
            return Err("SELECTION_IN_PROGRESS".to_owned());
        }
        if job.phase != Phase::Ready {
            return Err("ARTICLE_NOT_FOUND".to_owned());
        }
        job.phase = Phase::Selecting;
        Ok(())
    }

    pub(crate) fn set_tracks(
        &self,
        id: &str,
        tracks: Vec<crate::playlist::Track>,
    ) -> Result<(), String> {
        let mut jobs = self
            .0
            .lock()
            .map_err(|_| "PLAYBACK_STATE_FAILED".to_owned())?;
        let job = jobs
            .get_mut(id)
            .ok_or_else(|| "ARTICLE_NOT_FOUND".to_owned())?;
        job.tracks = tracks;
        job.phase = Phase::Selected;
        Ok(())
    }

    pub(crate) fn restore_ready(&self, id: &str) {
        if let Ok(mut jobs) = self.0.lock() {
            if let Some(job) = jobs.get_mut(id) {
                if job.phase == Phase::Selecting {
                    job.phase = Phase::Ready;
                }
            }
        }
    }

    pub(crate) fn selected_track(&self, id: &str, track_id: u64) -> Result<(), String> {
        let mut jobs = self
            .0
            .lock()
            .map_err(|_| "PLAYBACK_STATE_FAILED".to_owned())?;
        let job = jobs
            .get_mut(id)
            .filter(|job| job.expires_at > Instant::now())
            .ok_or_else(|| "ARTICLE_NOT_FOUND".to_owned())?;
        if job.phase != Phase::Selected || !job.tracks.iter().any(|track| track.id == track_id) {
            return Err("TRACK_NOT_SELECTED".to_owned());
        }
        Ok(())
    }
}
