use std::{
    collections::VecDeque,
    sync::{Arc, Mutex},
};

const MAX_JOBS: usize = 256;

#[derive(Clone, Default)]
pub(crate) struct PlaybackState(Arc<Mutex<VecDeque<PlaybackJob>>>);

#[derive(Clone)]
struct PlaybackJob {
    phase: Phase,
    id: String,
    tracks: Vec<crate::playlist::Track>,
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
        if id.is_empty() || id.len() > 128 || jobs.iter().any(|job| job.id == id) {
            return Err("GENERATION_IN_PROGRESS".to_owned());
        }
        if jobs.len() >= MAX_JOBS {
            jobs.pop_front();
        }
        jobs.push_back(PlaybackJob {
            id: id.to_owned(),
            phase: Phase::Generating,
            tracks: Vec::new(),
        });
        Ok(())
    }

    pub(crate) fn ready(&self, id: &str) -> Result<(), String> {
        let mut jobs = self
            .0
            .lock()
            .map_err(|_| "PLAYBACK_STATE_FAILED".to_owned())?;
        let job = jobs
            .iter_mut()
            .find(|job| job.id == id)
            .ok_or_else(|| "ARTICLE_NOT_FOUND".to_owned())?;
        job.phase = Phase::Ready;
        Ok(())
    }

    pub(crate) fn select(&self, id: &str) -> Result<(), String> {
        let mut jobs = self
            .0
            .lock()
            .map_err(|_| "PLAYBACK_STATE_FAILED".to_owned())?;
        let job = jobs
            .iter_mut()
            .find(|job| job.id == id)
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
            .iter_mut()
            .find(|job| job.id == id)
            .ok_or_else(|| "ARTICLE_NOT_FOUND".to_owned())?;
        job.tracks = tracks;
        job.phase = Phase::Selected;
        Ok(())
    }

    pub(crate) fn restore_ready(&self, id: &str) {
        if let Ok(mut jobs) = self.0.lock() {
            if let Some(job) = jobs.iter_mut().find(|job| job.id == id) {
                if job.phase == Phase::Selecting {
                    job.phase = Phase::Ready;
                }
            }
        }
    }

    pub(crate) fn selected_track(&self, id: &str, track_id: u64) -> Result<(), String> {
        let jobs = self
            .0
            .lock()
            .map_err(|_| "PLAYBACK_STATE_FAILED".to_owned())?;
        let job = jobs
            .iter()
            .find(|job| job.id == id)
            .ok_or_else(|| "ARTICLE_NOT_FOUND".to_owned())?;
        if job.phase != Phase::Selected || !job.tracks.iter().any(|track| track.id == track_id) {
            return Err("TRACK_NOT_SELECTED".to_owned());
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn retains_playback_until_the_oldest_id_is_evicted() {
        let state = PlaybackState::default();
        state.begin("first").unwrap();
        state.ready("first").unwrap();
        state.select("first").unwrap();
        state
            .set_tracks(
                "first",
                vec![crate::playlist::Track {
                    id: 42,
                    title: "曲".into(),
                    artist: "歌手".into(),
                    cover: None,
                }],
            )
            .unwrap();

        for i in 1..MAX_JOBS {
            state.begin(&i.to_string()).unwrap();
        }
        assert!(state.begin("first").is_err());
        assert!(state.selected_track("first", 42).is_ok());
        assert_eq!(
            state.selected_track("first", 43).unwrap_err(),
            "TRACK_NOT_SELECTED"
        );

        state.begin("next").unwrap();
        assert_eq!(
            state.selected_track("first", 42).unwrap_err(),
            "ARTICLE_NOT_FOUND"
        );
        assert!(state.ready("1").is_ok());
        assert!(state.ready("next").is_ok());
    }
}
