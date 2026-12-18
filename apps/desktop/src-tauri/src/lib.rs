mod article;
mod chatgpt;
mod media;
mod oauth_result;
mod osu;
mod playback;
mod playlist;

use tauri::{AppHandle, Manager};
use tauri_plugin_deep_link::DeepLinkExt;

fn show_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|_app, _argv, _cwd| {}))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_deep_link::init())
        .manage(chatgpt::OAuthState::default())
        .manage(osu::OsuSignInState::default())
        .manage(playback::PlaybackState::default())
        .invoke_handler(tauri::generate_handler![
            article::publish_article,
            article::get_nostr_pubkey,
            chatgpt::get_session,
            chatgpt::begin_sign_in,
            chatgpt::sign_out,
            chatgpt::list_models,
            chatgpt::run_prompt,
            osu::get_osu_session,
            osu::begin_osu_sign_in,
            osu::cancel_osu_sign_in,
            osu::sign_out_osu,
            playlist::select_playlist,
            media::load_track_audio,
        ])
        .setup(|app| {
            let handle = app.handle().clone();
            app.deep_link().on_open_url(move |event| {
                if event.urls().iter().any(|url| {
                    url.scheme() == "bikkuri"
                        && url.host_str() == Some("open")
                        && matches!(url.path(), "/" | "/article")
                }) {
                    show_main_window(&handle);
                }
            });
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("failed to build bikkuri.blog desktop app")
        .run(|_app, _event| {});
}
