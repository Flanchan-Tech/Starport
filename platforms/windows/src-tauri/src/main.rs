#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::collections::HashMap;
use std::time::Duration;

use base64::Engine as _;
use serde::Serialize;

mod entertainment;
mod game;
mod game_settings;
mod localization;
mod overlay;
mod util;

#[derive(Serialize)]
struct HttpResponse {
    status: u16,
    headers: HashMap<String, String>,
    body: String,
}

/// Native HTTP bridge used by the shared web core on Windows.
///
/// Upstream sources such as the RSI homepage, RSI Status, RSI Release View and
/// UEX do not send CORS headers. Android uses CapacitorHttp; the desktop shell
/// equivalent is this command. Only HTTPS GET requests are allowed and the
/// response body is returned as base64 bytes so compressed erkul blobs survive
/// the bridge unchanged.
#[tauri::command]
async fn http_request(
    url: String,
    headers: Option<HashMap<String, String>>,
    timeout_ms: Option<u64>,
) -> Result<HttpResponse, String> {
    if !url.starts_with("https://") {
        return Err("桌面端只允许访问 HTTPS 数据源".to_string());
    }

    let timeout = Duration::from_millis(timeout_ms.unwrap_or(45_000).clamp(5_000, 180_000));
    let client = reqwest::Client::builder()
        .timeout(timeout)
        .connect_timeout(Duration::from_secs(15))
        .user_agent(
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36 Starport/0.7.2",
        )
        .build()
        .map_err(|error| format!("HTTP 客户端初始化失败：{error}"))?;

    let mut request = client
        .get(&url)
        .header("Accept-Language", "zh-CN,zh;q=0.9,en;q=0.8");

    if let Some(headers) = headers {
        for (key, value) in headers {
            let lower = key.to_ascii_lowercase();
            // The reqwest client owns transport headers; do not let renderer
            // code override Host / Connection / Content-Length / User-Agent.
            if matches!(
                lower.as_str(),
                "host" | "content-length" | "connection" | "user-agent"
            ) {
                continue;
            }
            request = request.header(key, value);
        }
    }

    let response = request
        .send()
        .await
        .map_err(|error| format!("网络请求失败：{error}"))?;

    let status = response.status().as_u16();
    let mut out_headers = HashMap::new();
    if let Some(content_type) = response
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
    {
        out_headers.insert("content-type".to_string(), content_type.to_string());
    }

    let encoding = response
        .headers()
        .get(reqwest::header::CONTENT_ENCODING)
        .and_then(|value| value.to_str().ok())
        .unwrap_or("none")
        .to_string();
    let bytes = response
        .bytes()
        .await
        .map_err(|error| format!("读取响应失败（HTTP {status}，Content-Encoding: {encoding}）：{error}"))?;

    let body = base64::engine::general_purpose::STANDARD.encode(&bytes);
    Ok(HttpResponse {
        status,
        headers: out_headers,
        body,
    })
}

/// Open external links in the user's default browser instead of the WebView.
#[tauri::command]
fn open_external(url: String) -> Result<(), String> {
    if !(url.starts_with("https://") || url.starts_with("http://")) {
        return Err("只允许打开 http(s) 链接".to_string());
    }
    open::that_detached(&url).map_err(|error| format!("无法打开浏览器：{error}"))
}

fn main() {
    tauri::Builder::default()
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(overlay::handle_shortcut)
                .build(),
        )
        .manage(overlay::HotkeyState::new())
        .manage(entertainment::EntertainmentState::new())
        .setup(|app| {
            overlay::init(app.handle());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            http_request,
            open_external,
            game::detect_game_installations,
            game::inspect_game_installation,
            game::analyze_game_log,
            game_settings::get_game_settings,
            game_settings::preview_game_settings,
            game_settings::apply_game_settings,
            game_settings::restore_game_settings_backup,
            localization::get_localization_state,
            localization::install_localization,
            localization::restore_localization_backup,
            overlay::get_overlay_config,
            overlay::update_overlay_config,
            overlay::toggle_search_overlay_command,
            overlay::hide_search_overlay_command,
            overlay::overlay_pick_result,
            entertainment::open_entertainment,
            entertainment::entertainment_toolbar_ready,
            entertainment::entertainment_get_state,
            entertainment::entertainment_navigate,
            entertainment::entertainment_back,
            entertainment::entertainment_forward,
            entertainment::entertainment_reload,
            entertainment::entertainment_home,
            entertainment::entertainment_clear_cache,
            entertainment::entertainment_toggle_lock,
            entertainment::entertainment_start_drag,
            entertainment::entertainment_minimize,
            entertainment::entertainment_close
        ])
        .run(tauri::generate_context!())
        .expect("error while running Starport");
}
