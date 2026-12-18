mod article;
mod chatgpt;
mod osu;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|_app, _argv, _cwd| {}))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_deep_link::init())
        .manage(chatgpt::OAuthState::default())
        .invoke_handler(tauri::generate_handler![
            article::publish_article,
            chatgpt::get_session,
            chatgpt::begin_sign_in,
            chatgpt::sign_out,
            chatgpt::list_models,
            chatgpt::run_prompt,
            osu::get_osu_session,
            osu::begin_osu_sign_in,
            osu::sign_out_osu,
        ])
        .build(tauri::generate_context!())
        .expect("failed to build bikkuri.blog desktop app")
        .run(|_app, _event| {});
}
