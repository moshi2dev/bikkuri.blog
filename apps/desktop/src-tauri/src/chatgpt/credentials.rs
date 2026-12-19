use std::{
    fs::{self, OpenOptions},
    io::Write,
    path::{Path, PathBuf},
    sync::{Mutex, OnceLock},
    time::{SystemTime, UNIX_EPOCH},
};

use keyring::{Entry, Error as KeyringError};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};
use uuid::Uuid;

use super::{
    oauth::{refresh_tokens, revoke_refresh_token},
    ERROR_CREDENTIAL_REFRESH_FAILED, ERROR_PROMPT_ACCESS_REQUIRED,
};

const SERVICE_NAME: &str = "bikkuri.blog";
const ACCOUNT_NAME: &str = "chatgpt";

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Credential {
    pub client_id: String,
    pub subject: String,
    pub email: Option<String>,
    pub access_token: String,
    pub refresh_token: String,
    pub expires_at: u64,
    pub scopes: Vec<String>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Registration {
    pub client_id: String,
    pub subject: String,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionCache {
    pub connected: bool,
    pub email: Option<String>,
    pub can_run_prompts: bool,
}

fn registration_path(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_config_dir()
        .map(|directory| directory.join("chatgpt-registration.json"))
        .map_err(|_| "REQUEST_FAILED".to_owned())
}

fn host_id_path(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_config_dir()
        .map(|directory| directory.join("host-id"))
        .map_err(|_| "REQUEST_FAILED".to_owned())
}

fn credential_entry() -> Result<Entry, String> {
    Entry::new(SERVICE_NAME, ACCOUNT_NAME).map_err(|_| "REQUEST_FAILED".to_owned())
}

fn load_credential(entry: &Entry) -> Result<Option<Credential>, String> {
    match entry.get_password() {
        Ok(value) => serde_json::from_str(&value)
            .map(Some)
            .map_err(|_| "REQUEST_FAILED".to_owned()),
        Err(KeyringError::NoEntry) => Ok(None),
        Err(_) => Err("REQUEST_FAILED".to_owned()),
    }
}

#[cfg(windows)]
static SESSION: Mutex<Option<Credential>> = Mutex::new(None);

pub fn read_credential() -> Result<Option<Credential>, String> {
    #[cfg(windows)]
    let session = SESSION.lock().map_err(|_| "REQUEST_FAILED".to_owned())?;
    let stored = load_credential(&credential_entry()?)?;
    #[cfg(windows)]
    if let (Some(saved), Some(active)) = (&stored, session.as_ref()) {
        if saved.access_token.is_empty() && saved.refresh_token == active.refresh_token {
            return Ok(Some(active.clone()));
        }
    }
    Ok(stored)
}

fn save_credential(entry: &Entry, credential: &Credential) -> Result<(), KeyringError> {
    let value = serde_json::to_string(credential)
        .map_err(|e| KeyringError::PlatformFailure(Box::new(e)))?;
    entry.set_password(&value)
}

#[cfg(windows)]
fn save_windows_credential(
    entry: &Entry,
    credential: &Credential,
) -> Result<Option<Credential>, KeyringError> {
    match save_credential(entry, credential) {
        // Windows limits the UTF-16 password size. Keep a large access token
        // in memory and force a refresh on first use after a restart.
        Err(KeyringError::TooLong(..)) => {
            let saved = Credential {
                access_token: String::new(),
                expires_at: 0,
                ..credential.clone()
            };
            save_credential(entry, &saved)?;
            Ok(Some(credential.clone()))
        }
        result => result.map(|()| None),
    }
}

pub fn write_credential(credential: &Credential) -> Result<(), String> {
    let entry = credential_entry()?;
    #[cfg(windows)]
    {
        let mut session = SESSION.lock().map_err(|_| "REQUEST_FAILED".to_owned())?;
        *session =
            save_windows_credential(&entry, credential).map_err(|_| "REQUEST_FAILED".to_owned())?;
        Ok(())
    }
    #[cfg(not(windows))]
    save_credential(&entry, credential).map_err(|_| "REQUEST_FAILED".to_owned())
}

pub fn delete_credential() -> Result<(), String> {
    #[cfg(windows)]
    let mut session = SESSION.lock().map_err(|_| "REQUEST_FAILED".to_owned())?;
    match credential_entry()?.delete_credential() {
        Ok(()) | Err(KeyringError::NoEntry) => {
            #[cfg(windows)]
            {
                *session = None;
            }
            Ok(())
        }
        Err(_) => Err("REQUEST_FAILED".to_owned()),
    }
}

pub fn read_registration(app: &AppHandle) -> Result<Option<Registration>, String> {
    let path = registration_path(app)?;
    match fs::read_to_string(path) {
        Ok(value) => serde_json::from_str(&value)
            .map(Some)
            .map_err(|_| "REQUEST_FAILED".to_owned()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(_) => Err("REQUEST_FAILED".to_owned()),
    }
}

pub fn write_registration(app: &AppHandle, registration: &Registration) -> Result<(), String> {
    let path = registration_path(app)?;
    let directory = path.parent().ok_or_else(|| "REQUEST_FAILED".to_owned())?;
    fs::create_dir_all(directory).map_err(|_| "REQUEST_FAILED".to_owned())?;
    set_private_directory_permissions(directory)?;

    let temporary_path = directory.join(format!("registration-{}.tmp", Uuid::new_v4()));
    let value = serde_json::to_vec(registration).map_err(|_| "REQUEST_FAILED".to_owned())?;
    let mut options = OpenOptions::new();
    options.write(true).create_new(true);
    set_private_file_permissions(&mut options);
    let mut file = options
        .open(&temporary_path)
        .map_err(|_| "REQUEST_FAILED".to_owned())?;
    file.write_all(&value)
        .map_err(|_| "REQUEST_FAILED".to_owned())?;
    file.sync_all().map_err(|_| "REQUEST_FAILED".to_owned())?;
    fs::rename(temporary_path, path).map_err(|_| "REQUEST_FAILED".to_owned())
}

fn session_cache_path(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_config_dir()
        .map(|directory| directory.join("session.json"))
        .map_err(|_| "REQUEST_FAILED".to_owned())
}

fn read_session_cache_at(path: &Path) -> Result<Option<SessionCache>, String> {
    match fs::read_to_string(path) {
        Ok(value) => serde_json::from_str(&value)
            .map(Some)
            .map_err(|_| "REQUEST_FAILED".to_owned()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(_) => Err("REQUEST_FAILED".to_owned()),
    }
}

pub fn read_session_cache(app: &AppHandle) -> Result<Option<SessionCache>, String> {
    read_session_cache_at(&session_cache_path(app)?)
}

fn write_session_cache_at(path: &Path, cache: &SessionCache) -> Result<(), String> {
    let directory = path.parent().ok_or_else(|| "REQUEST_FAILED".to_owned())?;
    fs::create_dir_all(directory).map_err(|_| "REQUEST_FAILED".to_owned())?;
    set_private_directory_permissions(directory)?;

    let temporary_path = directory.join(format!("session-{}.tmp", Uuid::new_v4()));
    let value = serde_json::to_vec(cache).map_err(|_| "REQUEST_FAILED".to_owned())?;
    let mut options = OpenOptions::new();
    options.write(true).create_new(true);
    set_private_file_permissions(&mut options);
    let mut file = options
        .open(&temporary_path)
        .map_err(|_| "REQUEST_FAILED".to_owned())?;
    file.write_all(&value)
        .map_err(|_| "REQUEST_FAILED".to_owned())?;
    file.sync_all().map_err(|_| "REQUEST_FAILED".to_owned())?;
    fs::rename(temporary_path, path).map_err(|_| "REQUEST_FAILED".to_owned())
}

pub fn write_session_cache(app: &AppHandle, cache: &SessionCache) -> Result<(), String> {
    write_session_cache_at(&session_cache_path(app)?, cache)
}

pub fn cache_from_credential(credential: &Credential) -> SessionCache {
    SessionCache {
        connected: true,
        email: credential.email.clone(),
        can_run_prompts: has_prompt_access(credential),
    }
}

pub fn get_host_id(app: &AppHandle) -> Result<String, String> {
    let path = host_id_path(app)?;
    match fs::read_to_string(&path) {
        Ok(value) => return Ok(value.trim().to_owned()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
        Err(_) => return Err("REQUEST_FAILED".to_owned()),
    }

    let directory = path.parent().ok_or_else(|| "REQUEST_FAILED".to_owned())?;
    fs::create_dir_all(directory).map_err(|_| "REQUEST_FAILED".to_owned())?;
    set_private_directory_permissions(directory)?;

    let host_id = format!("urn:uuid:{}", Uuid::new_v4());
    let mut options = OpenOptions::new();
    options.write(true).create_new(true);
    set_private_file_permissions(&mut options);
    match options.open(&path) {
        Ok(mut file) => {
            file.write_all(host_id.as_bytes())
                .map_err(|_| "REQUEST_FAILED".to_owned())?;
            file.sync_all().map_err(|_| "REQUEST_FAILED".to_owned())?;
            Ok(host_id)
        }
        Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => fs::read_to_string(path)
            .map(|value| value.trim().to_owned())
            .map_err(|_| "REQUEST_FAILED".to_owned()),
        Err(_) => Err("REQUEST_FAILED".to_owned()),
    }
}

#[cfg(unix)]
fn set_private_directory_permissions(path: &Path) -> Result<(), String> {
    use std::os::unix::fs::PermissionsExt;
    fs::set_permissions(path, fs::Permissions::from_mode(0o700))
        .map_err(|_| "REQUEST_FAILED".to_owned())
}

#[cfg(not(unix))]
fn set_private_directory_permissions(_path: &Path) -> Result<(), String> {
    Ok(())
}

#[cfg(unix)]
fn set_private_file_permissions(options: &mut OpenOptions) {
    use std::os::unix::fs::OpenOptionsExt;
    options.mode(0o600);
}

#[cfg(not(unix))]
fn set_private_file_permissions(_options: &mut OpenOptions) {}

pub fn has_prompt_access(credential: &Credential) -> bool {
    credential
        .scopes
        .iter()
        .any(|scope| scope == "chatgpt.tokens.use.direct")
}

pub fn current_time_millis() -> Result<u64, String> {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_millis() as u64)
        .map_err(|_| "REQUEST_FAILED".to_owned())
}

pub fn get_usable_credential() -> Result<Credential, String> {
    static REFRESH_LOCK: OnceLock<Mutex<()>> = OnceLock::new();
    let credential = read_credential()?.ok_or_else(|| ERROR_PROMPT_ACCESS_REQUIRED.to_owned())?;
    if !has_prompt_access(&credential) {
        return Err(ERROR_PROMPT_ACCESS_REQUIRED.to_owned());
    }
    if credential.expires_at > current_time_millis()?.saturating_add(60_000) {
        return Ok(credential);
    }

    let _guard = REFRESH_LOCK
        .get_or_init(|| Mutex::new(()))
        .lock()
        .map_err(|_| ERROR_CREDENTIAL_REFRESH_FAILED.to_owned())?;
    let latest = read_credential()?.ok_or_else(|| ERROR_PROMPT_ACCESS_REQUIRED.to_owned())?;
    if !has_prompt_access(&latest) {
        return Err(ERROR_PROMPT_ACCESS_REQUIRED.to_owned());
    }
    if latest.expires_at > current_time_millis()?.saturating_add(60_000) {
        return Ok(latest);
    }

    let (access_token, refresh_token, expires_in, scopes) =
        refresh_tokens(&latest.client_id, &latest.refresh_token)?;
    let refreshed = Credential {
        access_token,
        refresh_token,
        expires_at: current_time_millis()?.saturating_add(expires_in.saturating_mul(1000)),
        scopes: scopes.unwrap_or(latest.scopes),
        ..latest
    };
    write_credential(&refreshed)?;
    Ok(refreshed)
}

pub fn revoke_credential(credential: &Credential) -> bool {
    for attempt in 0..3 {
        match revoke_refresh_token(&credential.client_id, &credential.refresh_token) {
            Ok(()) => return true,
            Err(_) if attempt < 2 => {
                std::thread::sleep(std::time::Duration::from_millis(250 * (attempt + 1)));
            }
            Err(_) => return false,
        }
    }
    false
}

#[cfg(test)]
#[test]
fn session_cache_reflects_prompt_access_and_email() {
    let credential = Credential {
        client_id: "client".into(),
        subject: "subject".into(),
        email: Some("user@example.com".into()),
        access_token: "access".into(),
        refresh_token: "refresh".into(),
        expires_at: 123456,
        scopes: vec!["chatgpt.tokens.use.direct".into()],
    };
    let cache = cache_from_credential(&credential);
    assert!(cache.connected);
    assert!(cache.can_run_prompts);
    assert_eq!(cache.email, credential.email);

    let without_prompt_access = Credential {
        scopes: vec!["openid".into()],
        ..credential.clone()
    };
    let cache = cache_from_credential(&without_prompt_access);
    assert!(cache.connected);
    assert!(!cache.can_run_prompts);
}

#[cfg(test)]
#[test]
fn session_cache_round_trips_without_touching_keyring() {
    let directory = std::env::temp_dir().join(format!("bikkuri-session-test-{}", Uuid::new_v4()));
    fs::create_dir_all(&directory).unwrap();
    let path = directory.join("session.json");

    assert_eq!(read_session_cache_at(&path).unwrap(), None);

    let cache = SessionCache {
        connected: true,
        email: Some("user@example.com".into()),
        can_run_prompts: true,
    };
    write_session_cache_at(&path, &cache).unwrap();
    assert_eq!(read_session_cache_at(&path).unwrap(), Some(cache));

    fs::remove_dir_all(&directory).unwrap();
}

#[cfg(all(test, windows))]
#[test]
fn oversized_windows_credential_keeps_access_token_only_in_memory() {
    let entry = Entry::new("bikkuri.blog.test", &Uuid::new_v4().to_string()).unwrap();
    let credential = Credential {
        client_id: "client".into(),
        subject: "subject".into(),
        email: None,
        access_token: "a".repeat(5000),
        refresh_token: "refresh".into(),
        expires_at: 123456,
        scopes: vec!["chatgpt.tokens.use.direct".into()],
    };
    assert!(matches!(
        save_credential(&entry, &credential),
        Err(KeyringError::TooLong(..))
    ));
    let active = save_windows_credential(&entry, &credential)
        .unwrap()
        .unwrap();
    let stored = load_credential(&entry);
    entry.delete_credential().unwrap();
    let stored = stored.unwrap().unwrap();
    assert_eq!(active.access_token, credential.access_token);
    assert!(stored.access_token.is_empty());
    assert_eq!(stored.expires_at, 0);
    assert_eq!(stored.refresh_token, credential.refresh_token);
    assert!(has_prompt_access(&stored));
}
