#[cfg(any(not(debug_assertions), test))]
use std::str;
#[cfg(not(debug_assertions))]
use std::{fs, io, sync::Mutex, thread, time::Duration};
#[cfg(not(debug_assertions))]
use tauri::Manager;
#[cfg(not(debug_assertions))]
use tauri::State;
#[cfg(not(debug_assertions))]
use tauri_plugin_shell::{
    process::{CommandChild, CommandEvent},
    ShellExt,
};

#[cfg(not(debug_assertions))]
struct LocalApi {
    port: u16,
    _child: Mutex<CommandChild>,
}

#[cfg(not(debug_assertions))]
#[tauri::command]
fn api_port(api: State<'_, LocalApi>) -> u16 {
    api.port
}

#[cfg(any(not(debug_assertions), test))]
fn parse_api_port(line: &[u8]) -> Option<u16> {
    str::from_utf8(line)
        .ok()?
        .trim()
        .parse::<u16>()
        .ok()
        .filter(|port| *port != 0)
}

#[cfg(not(debug_assertions))]
fn start_local_api(app: &mut tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    let cache_dir = app.path().app_cache_dir()?;
    fs::create_dir_all(&cache_dir)?;
    let (mut events, child) = app
        .shell()
        .sidecar("bikkuri-api")?
        .env("PKG_NATIVE_CACHE_PATH", cache_dir)
        .kill_on_drop(true)
        .spawn()?;
    // sidecar が選んだ一時ポートを標準出力から受け取り、画面へ渡す
    let port = (0..200).find_map(|_| {
        match events.try_recv() {
            Ok(CommandEvent::Stdout(line)) => parse_api_port(&line),
            Ok(_) | Err(_) => None,
        }
        .or_else(|| {
            thread::sleep(Duration::from_millis(25));
            None
        })
    });
    let Some(port) = port else {
        return Err(Box::new(io::Error::other(
            "The local API server did not start within five seconds.",
        )));
    };

    app.manage(LocalApi {
        port,
        _child: Mutex::new(child),
    });
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::parse_api_port;

    #[test]
    fn sidecar_port_output_is_parsed() {
        assert_eq!(parse_api_port(b"43123\n"), Some(43123));
        assert_eq!(parse_api_port(b""), None);
        assert_eq!(parse_api_port(b"port unavailable\n"), None);
        assert_eq!(parse_api_port(b"0\n"), None);
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|_app, _argv, _cwd| {}))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_shell::init())
        .setup(|app| {
            #[cfg(not(debug_assertions))]
            start_local_api(app)?;
            #[cfg(debug_assertions)]
            let _ = app;
            Ok(())
        });

    #[cfg(not(debug_assertions))]
    let builder = builder.invoke_handler(tauri::generate_handler![api_port]);

    builder
        .build(tauri::generate_context!())
        .expect("failed to build bikkuri.blog desktop app")
        .run(|_app, _event| {});
}
