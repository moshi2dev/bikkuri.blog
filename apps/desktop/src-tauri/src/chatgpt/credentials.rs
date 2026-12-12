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

pub fn read_credential() -> Result<Option<Credential>, String> {
    match credential_entry()?.get_password() {
        Ok(value) => serde_json::from_str(&value)
            .map(Some)
            .map_err(|_| "REQUEST_FAILED".to_owned()),
        Err(KeyringError::NoEntry) => Ok(None),
        Err(_) => Err("REQUEST_FAILED".to_owned()),
    }
}

pub fn write_credential(credential: &Credential) -> Result<(), String> {
    let value = serde_json::to_string(credential).map_err(|_| "REQUEST_FAILED".to_owned())?;
    credential_entry()?
        .set_password(&value)
        .map_err(|_| "REQUEST_FAILED".to_owned())
}

pub fn delete_credential() -> Result<(), String> {
    match credential_entry()?.delete_credential() {
        Ok(()) | Err(KeyringError::NoEntry) => Ok(()),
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
