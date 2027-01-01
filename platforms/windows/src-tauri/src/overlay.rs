//! Global hotkeys + the translucent global-search floating window.
//!
//! The search overlay is a small, frameless, transparent, always-on-top
//! window that hosts the regular app route `#/overlay`. Three global shortcuts
//! are configurable from the 游戏设置 → 悬浮窗与快捷键 tab:
//!
//! * toggle the global-search overlay
//! * open / focus the 舰载娱乐系统 mini browser
//! * toggle its click-through (mouse pass-through) lock

use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutEvent, ShortcutState};

const OVERLAY_LABEL: &str = "search-overlay";

pub const DEFAULT_OVERLAY_HOTKEY: &str = "Ctrl+Shift+Space";
pub const DEFAULT_ENTERTAINMENT_HOTKEY: &str = "Ctrl+Shift+E";
pub const DEFAULT_LOCK_HOTKEY: &str = "Ctrl+Shift+L";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct HotkeyConfig {
    pub overlay_hotkey: String,
    pub entertainment_hotkey: String,
    pub lock_hotkey: String,
}

impl Default for HotkeyConfig {
    fn default() -> Self {
        HotkeyConfig {
            overlay_hotkey: DEFAULT_OVERLAY_HOTKEY.to_string(),
            entertainment_hotkey: DEFAULT_ENTERTAINMENT_HOTKEY.to_string(),
            lock_hotkey: DEFAULT_LOCK_HOTKEY.to_string(),
        }
    }
}

impl HotkeyConfig {
    pub fn defaults() -> Self {
        Self::default()
    }
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct HotkeyConfigView {
    pub overlay_hotkey: String,
    pub entertainment_hotkey: String,
    pub lock_hotkey: String,
    pub defaults: HotkeyConfig,
    pub warnings: Vec<String>,
    pub entertainment_open: bool,
    pub entertainment_locked: bool,
    pub overlay_visible: bool,
}

pub struct HotkeyState {
    pub config: Mutex<HotkeyConfig>,
    pub warnings: Mutex<Vec<String>>,
}

impl HotkeyState {
    pub fn new() -> Self {
        HotkeyState {
            config: Mutex::new(HotkeyConfig::default()),
            warnings: Mutex::new(Vec::new()),
        }
    }
}

impl Default for HotkeyState {
    fn default() -> Self {
        Self::new()
    }
}

fn config_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|error| format!("无法定位应用数据目录：{error}"))?
        .join("game-tools");
    fs::create_dir_all(&dir).map_err(|error| format!("无法创建配置目录：{error}"))?;
    Ok(dir.join("overlay.json"))
}

fn parse_shortcut(input: &str) -> Result<Shortcut, String> {
    input
        .trim()
        .parse::<Shortcut>()
        .map_err(|_| format!("无效的快捷键「{input}」"))
}

fn validate_hotkey(name: &str, input: &str) -> Result<Shortcut, String> {
    let trimmed = input.trim();
    if trimmed.is_empty() {
        return Err(format!("「{name}」不能为空"));
    }
    let shortcut = parse_shortcut(trimmed).map_err(|_| {
        format!("「{name}」格式无效：{trimmed}（示例：Ctrl+Shift+Space）")
    })?;
    if shortcut.mods.is_empty() {
        return Err(format!(
            "「{name}」需要至少一个修饰键（Ctrl / Alt / Shift / Win）与一个主键"
        ));
    }
    Ok(shortcut)
}

fn same_hotkey(a: &Shortcut, b: &Shortcut) -> bool {
    a.mods == b.mods && a.key == b.key
}

fn load_config(app: &AppHandle) -> HotkeyConfig {
    let Ok(path) = config_path(app) else {
        return HotkeyConfig::default();
    };
    let Ok(bytes) = fs::read(&path) else {
        return HotkeyConfig::default();
    };
    let mut warnings: Vec<String> = Vec::new();
    let parsed = serde_json::from_slice::<HotkeyConfig>(&bytes);
    let mut config = match parsed {
        Ok(config) => config,
        Err(_) => {
            warnings.push("快捷键配置文件无法解析，已恢复默认快捷键。".to_string());
            HotkeyConfig::default()
        }
    };
    // Validate individual values; fall back to defaults for invalid ones.
    if validate_hotkey("全局搜索悬浮窗", &config.overlay_hotkey).is_err() {
        config.overlay_hotkey = DEFAULT_OVERLAY_HOTKEY.to_string();
        warnings.push("全局搜索悬浮窗快捷键无效，已恢复默认值。".to_string());
    }
    if validate_hotkey("舰载娱乐系统", &config.entertainment_hotkey).is_err() {
        config.entertainment_hotkey = DEFAULT_ENTERTAINMENT_HOTKEY.to_string();
        warnings.push("舰载娱乐系统快捷键无效，已恢复默认值。".to_string());
    }
    if validate_hotkey("鼠标穿透锁切换", &config.lock_hotkey).is_err() {
        config.lock_hotkey = DEFAULT_LOCK_HOTKEY.to_string();
        warnings.push("鼠标穿透锁快捷键无效，已恢复默认值。".to_string());
    }
    if let Some(state) = app.try_state::<HotkeyState>() {
        if let Ok(mut slot) = state.warnings.lock() {
            *slot = warnings;
        }
    }
    config
}

fn save_config(app: &AppHandle, config: &HotkeyConfig) -> Result<(), String> {
    let path = config_path(app)?;
    let bytes = serde_json::to_vec_pretty(config)
        .map_err(|error| format!("无法序列化快捷键配置：{error}"))?;
    crate::util::write_atomic(&path, &bytes)
}

fn validated_pairs(config: &HotkeyConfig) -> Result<Vec<(&'static str, String, Shortcut)>, String> {
    let raw = [
        ("全局搜索悬浮窗", config.overlay_hotkey.as_str()),
        ("舰载娱乐系统", config.entertainment_hotkey.as_str()),
        ("鼠标穿透锁切换", config.lock_hotkey.as_str()),
    ];
    let mut parsed: Vec<(&'static str, String, Shortcut)> = Vec::new();
    for (name, input) in raw {
        let shortcut = validate_hotkey(name, input)?;
        if parsed
            .iter()
            .any(|(_, _, existing)| same_hotkey(existing, &shortcut))
        {
            return Err(format!("快捷键「{name}」与其他功能重复，请为每个功能设置不同组合"));
        }
        parsed.push((name, input.to_string(), shortcut));
    }
    Ok(parsed)
}

fn register_initial(app: &AppHandle, config: &HotkeyConfig) {
    let mut warnings: Vec<String> = Vec::new();
    match validated_pairs(config) {
        Ok(pairs) => {
            let manager = app.global_shortcut();
            for (name, input, shortcut) in pairs {
                if let Err(error) = manager.register(shortcut) {
                    warnings.push(format!(
                        "无法注册「{name}」{input}：{error}（可能已被其他程序占用，可在设置中更换）"
                    ));
                }
            }
        }
        Err(error) => warnings.push(error),
    }
    if let Some(state) = app.try_state::<HotkeyState>() {
        if let Ok(mut slot) = state.warnings.lock() {
            *slot = warnings;
        }
    }
}

/// Called from the app setup hook. Loads the persisted shortcut config and
/// registers the hotkeys asynchronously (registration blocks on the main
/// thread inside the plugin).
pub fn init(app: &AppHandle) {
    let config = load_config(app);
    if let Some(state) = app.try_state::<HotkeyState>() {
        if let Ok(mut slot) = state.config.lock() {
            *slot = config.clone();
        }
    }
    let handle = app.clone();
    tauri::async_runtime::spawn(async move {
        register_initial(&handle, &config);
    });
}

pub fn handle_shortcut(app: &AppHandle, shortcut: &Shortcut, event: ShortcutEvent) {
    if event.state != ShortcutState::Pressed {
        return;
    }
    let Some(state) = app.try_state::<HotkeyState>() else {
        return;
    };
    let config = match state.config.lock() {
        Ok(guard) => guard.clone(),
        Err(_) => return,
    };
    let matches = |input: &str| -> bool {
        parse_shortcut(input)
            .map(|parsed| same_hotkey(&parsed, shortcut))
            .unwrap_or(false)
    };
    if matches(&config.overlay_hotkey) {
        let handle = app.clone();
        std::thread::spawn(move || {
            let _ = toggle_search_overlay(&handle);
        });
    } else if matches(&config.entertainment_hotkey) {
        let handle = app.clone();
        std::thread::spawn(move || {
            let _ = crate::entertainment::open_or_focus_entertainment(&handle);
        });
    } else if matches(&config.lock_hotkey) {
        let _ = crate::entertainment::toggle_click_through(app);
    }
}

// ---------------------------------------------------------------------------
// Search overlay window
// ---------------------------------------------------------------------------

pub fn show_search_overlay(app: &AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window(OVERLAY_LABEL) {
        window
            .show()
            .map_err(|error| format!("无法显示搜索悬浮窗：{error}"))?;
        window
            .set_focus()
            .map_err(|error| format!("无法聚焦搜索悬浮窗：{error}"))?;
        return Ok(());
    }
    let mut builder = WebviewWindowBuilder::new(
        app,
        OVERLAY_LABEL,
        WebviewUrl::App("index.html#/overlay".into()),
    )
    .title("星港 · 全局搜索")
    .inner_size(760.0, 640.0)
    .resizable(false)
    .maximizable(false)
    .minimizable(false)
    .decorations(false)
    .transparent(true)
    .shadow(false)
    .always_on_top(true)
    .skip_taskbar(true)
    .focused(true)
    .center();
    // WebView2 rejects a second WebView whose environment options differ from
    // the existing ones for the same data directory. Inherit the main window's
    // additional browser args (needed for debug/QA profiles such as CDP).
    if let Some(args) = app
        .config()
        .app
        .windows
        .iter()
        .find(|window| window.label == "main")
        .and_then(|window| window.additional_browser_args.clone())
    {
        builder = builder.additional_browser_args(&args);
    }
    let window = builder
        .build()
        .map_err(|error| format!("无法创建搜索悬浮窗：{error}"))?;
    let _ = window.set_focus();
    Ok(())
}

pub fn toggle_search_overlay(app: &AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window(OVERLAY_LABEL) {
        let visible = window.is_visible().unwrap_or(false);
        let focused = window.is_focused().unwrap_or(false);
        if visible && focused {
            window
                .hide()
                .map_err(|error| format!("无法隐藏搜索悬浮窗：{error}"))?;
            return Ok(());
        }
        window
            .show()
            .map_err(|error| format!("无法显示搜索悬浮窗：{error}"))?;
        window
            .set_focus()
            .map_err(|error| format!("无法聚焦搜索悬浮窗：{error}"))?;
        return Ok(());
    }
    show_search_overlay(app)
}

pub fn hide_search_overlay(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(OVERLAY_LABEL) {
        let _ = window.hide();
    }
}

fn current_view(app: &AppHandle) -> HotkeyConfigView {
    let state = app.state::<HotkeyState>();
    let config = state
        .config
        .lock()
        .map(|guard| guard.clone())
        .unwrap_or_default();
    let warnings = state
        .warnings
        .lock()
        .map(|guard| guard.clone())
        .unwrap_or_default();
    HotkeyConfigView {
        overlay_hotkey: config.overlay_hotkey.clone(),
        entertainment_hotkey: config.entertainment_hotkey.clone(),
        lock_hotkey: config.lock_hotkey.clone(),
        defaults: HotkeyConfig::defaults(),
        warnings,
        entertainment_open: crate::entertainment::is_open(app),
        entertainment_locked: crate::entertainment::is_locked(app),
        overlay_visible: app
            .get_webview_window(OVERLAY_LABEL)
            .and_then(|window| window.is_visible().ok())
            .unwrap_or(false),
    }
}

#[tauri::command]
pub async fn get_overlay_config(app: AppHandle) -> Result<HotkeyConfigView, String> {
    Ok(current_view(&app))
}

#[tauri::command]
pub async fn update_overlay_config(
    app: AppHandle,
    config: HotkeyConfig,
) -> Result<HotkeyConfigView, String> {
    let pairs = validated_pairs(&config)?;
    let old_config = {
        let state = app.state::<HotkeyState>();
        state
            .config
            .lock()
            .map(|guard| guard.clone())
            .unwrap_or_default()
    };
    let new_shortcuts: Vec<Shortcut> = pairs.iter().map(|(_, _, shortcut)| *shortcut).collect();

    let manager = app.global_shortcut();
    let _ = manager.unregister_all();
    let mut registered: Vec<Shortcut> = Vec::new();
    let mut errors: Vec<String> = Vec::new();
    for (name, input, shortcut) in &pairs {
        match manager.register(*shortcut) {
            Ok(()) => registered.push(*shortcut),
            Err(error) => errors.push(format!("{name} {input}：{error}")),
        }
    }
    if !errors.is_empty() {
        for shortcut in &registered {
            let _ = manager.unregister(*shortcut);
        }
        // Restore the previously working shortcuts.
        if let Ok(old_pairs) = validated_pairs(&old_config) {
            for (_, _, shortcut) in old_pairs {
                let _ = manager.register(shortcut);
            }
        }
        return Err(format!(
            "快捷键注册失败（可能已被其他程序占用）：{}。旧快捷键已保留。",
            errors.join("；")
        ));
    }

    save_config(&app, &config)?;
    {
        let state = app.state::<HotkeyState>();
        if let Ok(mut slot) = state.config.lock() {
            *slot = config.clone();
        };
        if let Ok(mut slot) = state.warnings.lock() {
            slot.clear();
        };
    }
    let _ = new_shortcuts;
    Ok(current_view(&app))
}

#[tauri::command]
pub async fn toggle_search_overlay_command(app: AppHandle) -> Result<(), String> {
    toggle_search_overlay(&app)
}

#[tauri::command]
pub async fn hide_search_overlay_command(app: AppHandle) -> Result<(), String> {
    hide_search_overlay(&app);
    Ok(())
}

#[tauri::command]
pub async fn overlay_pick_result(app: AppHandle, path: String) -> Result<(), String> {
    let trimmed = path.trim();
    if !trimmed.starts_with('/') || trimmed.starts_with("//") || trimmed.len() > 1024 {
        return Err("无效的跳转路径".to_string());
    }
    if let Some(main) = app.get_webview_window("main") {
        let _ = app.emit_to(
            tauri::EventTarget::Webview {
                label: "main".to_string(),
            },
            "overlay:navigate",
            trimmed.to_string(),
        );
        let _ = main.show();
        let _ = main.unminimize();
        let _ = main.set_focus();
    }
    hide_search_overlay(&app);
    Ok(())
}
