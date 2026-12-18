fn main() {
    const LOCAL: &str = "../.env.local";
    println!("cargo:rerun-if-env-changed=OSU_AUTH_URL");
    println!("cargo:rerun-if-changed={LOCAL}");
    if std::env::var_os("OSU_AUTH_URL").is_none() && std::path::Path::new(LOCAL).is_file() {
        let vars = dotenvy::from_path_iter(LOCAL).expect(".env.local を読み込めません");
        for item in vars {
            let Ok((key, value)) = item else {
                panic!(".env.local の書式を確認してください");
            };
            if key == "OSU_AUTH_URL" {
                assert!(
                    !value.contains(['\r', '\n']),
                    "OSU_AUTH_URL に改行は使えません"
                );
                println!("cargo:rustc-env=OSU_AUTH_URL={value}");
            }
        }
    }
    tauri_build::build()
}
