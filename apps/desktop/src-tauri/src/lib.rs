mod article;
mod chatgpt;
mod media;
mod osu;
mod playback;
mod playlist;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|_app, _argv, _cwd| {}))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_deep_link::init());

    chatgpt::register_commands(builder)
        .build(tauri::generate_context!())
        .expect("failed to build bikkuri.blog desktop app")
        .run(|_app, _event| {});
}
