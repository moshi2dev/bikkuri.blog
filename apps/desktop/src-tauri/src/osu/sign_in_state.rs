use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc, Mutex,
};

pub(super) const CANCELLED: &str = "OSU_SIGN_IN_CANCELLED";

#[derive(Clone, Default)]
pub(crate) struct OsuSignInState(Arc<Mutex<Option<Arc<AtomicBool>>>>);

pub(super) struct Attempt {
    state: OsuSignInState,
    cancelled: Arc<AtomicBool>,
}

impl OsuSignInState {
    pub(super) fn start(&self) -> Result<Attempt, &'static str> {
        let mut active = self.0.lock().map_err(|_| super::ERROR)?;
        if active.is_some() {
            return Err("osu!の認証を待っています。キャンセルしてから再試行してください。");
        }
        let cancelled = Arc::new(AtomicBool::new(false));
        *active = Some(cancelled.clone());
        Ok(Attempt {
            state: self.clone(),
            cancelled,
        })
    }

    pub(super) fn cancel(&self) -> Result<(), &'static str> {
        if let Some(active) = self.0.lock().map_err(|_| super::ERROR)?.as_ref() {
            active.store(true, Ordering::Release);
        }
        Ok(())
    }
}

impl Attempt {
    pub(super) fn check(&self) -> Result<(), &'static str> {
        if self.cancelled.load(Ordering::Acquire) {
            Err(CANCELLED)
        } else {
            Ok(())
        }
    }
}

impl Drop for Attempt {
    fn drop(&mut self) {
        if let Ok(mut active) = self.state.0.lock() {
            *active = None;
        }
    }
}
