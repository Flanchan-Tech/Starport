//! 「舰载娱乐系统」— an independent always-on-top, resizable mini browser
//! built as one native window containing two WebViews:
//!
//! * `entertainment-toolbar` — a small local app page with the browser chrome
//!   (back / forward / reload / home / URL / clear cache / click-through lock /
//!   close).
//! * `entertainment-content` — the actual web page. It is resized with the
//!   window and gives up the top 40px while the toolbar is visible.
//!
//! The toolbar hides when the window loses focus (or while click-through is
//! locked). Click-through is toggled with a global shortcut or the lock button.
//! Cookies are kept when clearing the cache (only disk cache + cache storage
//! are cleared). Closing destroys the window and its WebView2 instances so
//! resources are released immediately.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc;
use std::sync::Mutex;
use std::time::Duration;

use serde::Serialize;
use tauri::webview::{PageLoadEvent, PlatformWebview, WebviewBuilder};
use tauri::{
    AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, Url, WebviewUrl, Window, WindowEvent,
};
use webview2_com::{
    ClearBrowsingDataCompletedHandler, Microsoft::Web::WebView2::Win32::*,
};
use windows_core::Interface as _;

const WINDOW_LABEL: &str = "entertainment";
const TOOLBAR_LABEL: &str = "entertainment-toolbar";
const CONTENT_LABEL: &str = "entertainment-content";
const TOOLBAR_HEIGHT: f64 = 40.0;

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct EntStatePayload {
    pub url: String,
    pub loading: bool,
    pub locked: bool,
    pub toolbar_visible: bool,
}

pub struct EntertainmentState {
    locked: AtomicBool,
    toolbar_visible: AtomicBool,
    loading: AtomicBool,
    current_url: Mutex<String>,
    home_url: Mutex<String>,
}

impl EntertainmentState {
    pub fn new() -> Self {
        EntertainmentState {
            locked: AtomicBool::new(false),
            toolbar_visible: AtomicBool::new(true),
            loading: AtomicBool::new(false),
            current_url: Mutex::new(String::new()),
            home_url: Mutex::new(String::new()),
        }
    }
}

impl Default for EntertainmentState {
    fn default() -> Self {
        Self::new()
    }
}

pub fn is_open(app: &AppHandle) -> bool {
    app.get_window(WINDOW_LABEL).is_some()
}

pub fn is_locked(app: &AppHandle) -> bool {
    app.state::<EntertainmentState>()
        .locked
        .load(Ordering::SeqCst)
}

fn current_payload(app: &AppHandle) -> EntStatePayload {
    let state = app.state::<EntertainmentState>();
    let mut url = state.current_url.lock().map(|v| v.clone()).unwrap_or_default();
    if url.is_empty() {
        if let Some(content) = app.get_webview(CONTENT_LABEL) {
            if let Ok(actual) = content.url() {
                url = actual.to_string();
            }
        }
    }
    EntStatePayload {
        url,
        loading: state.loading.load(Ordering::SeqCst),
        locked: state.locked.load(Ordering::SeqCst),
        toolbar_visible: state.toolbar_visible.load(Ordering::SeqCst),
    }
}

fn emit_state(app: &AppHandle, url: Option<String>, loading: Option<bool>) {
    let state = app.state::<EntertainmentState>();
    let mut current = url.unwrap_or_else(|| {
        state
            .current_url
            .lock()
            .map(|v| v.clone())
            .unwrap_or_default()
    });
    if current.is_empty() {
        if let Some(content) = app.get_webview(CONTENT_LABEL) {
            if let Ok(actual) = content.url() {
                current = actual.to_string();
            }
        }
    }
    let payload = EntStatePayload {
        url: current,
        loading: loading.unwrap_or_else(|| state.loading.load(Ordering::SeqCst)),
        locked: state.locked.load(Ordering::SeqCst),
        toolbar_visible: state.toolbar_visible.load(Ordering::SeqCst),
    };
    let _ = app.emit_to(TOOLBAR_LABEL, "entertainment-state", payload);
}

/// Position the two WebViews inside the window. The toolbar occupies the top
/// 40 logical pixels when visible; otherwise the content fills the window.
fn layout(window: &Window, app: &AppHandle) {
    let state = app.state::<EntertainmentState>();
    let Ok(size) = window.inner_size() else {
        return;
    };
    let scale = window.scale_factor().unwrap_or(1.0);
    let width = (size.width as f64 / scale).max(1.0);
    let height = (size.height as f64 / scale).max(1.0);
    let show_toolbar =
        state.toolbar_visible.load(Ordering::SeqCst) && !state.locked.load(Ordering::SeqCst);
    let bar = if show_toolbar { TOOLBAR_HEIGHT } else { 0.0 };

    if let Some(toolbar) = app.get_webview(TOOLBAR_LABEL) {
        let _ = toolbar.set_position(LogicalPosition::new(0.0, 0.0));
        let _ = toolbar.set_size(LogicalSize::new(width, TOOLBAR_HEIGHT));
        if show_toolbar {
            let _ = toolbar.show();
        } else {
            let _ = toolbar.hide();
        }
    }
    if let Some(content) = app.get_webview(CONTENT_LABEL) {
        let _ = content.set_position(LogicalPosition::new(0.0, bar));
        let _ = content.set_size(LogicalSize::new(width, (height - bar).max(1.0)));
    }
}

/// Create the entertainment window, or bring the existing one to the front.
/// On Windows this must not be called on the main thread while adding child
/// WebViews (Tauri's multiwebview note), so commands are async and the global
/// shortcut handler spawns a thread.
pub fn open_or_focus_entertainment(app: &AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_window(WINDOW_LABEL) {
        // A previous creation may have failed after the window itself was
        // created (e.g. WebView creation error). Drop such a stale window and
        // recreate it from scratch.
        if app.get_webview(CONTENT_LABEL).is_none() {
            let _ = window.destroy();
            std::thread::sleep(Duration::from_millis(150));
        } else {
        let state = app.state::<EntertainmentState>();
        let was_locked = state.locked.swap(false, Ordering::SeqCst);
        if was_locked {
            let _ = window.set_ignore_cursor_events(false);
        }
        state.toolbar_visible.store(true, Ordering::SeqCst);
        let _ = window.show();
        let _ = window.unminimize();
        layout(&window, app);
        let _ = window.set_focus();
        emit_state(app, None, None);
        return Ok(());
        }
    }

    const WIDTH: f64 = 960.0;
    const HEIGHT: f64 = 620.0;

    {
        let state = app.state::<EntertainmentState>();
        state.locked.store(false, Ordering::SeqCst);
        state.toolbar_visible.store(true, Ordering::SeqCst);
        state.loading.store(false, Ordering::SeqCst);
        if let Ok(mut url) = state.current_url.lock() {
            url.clear();
        };
        if let Ok(mut home) = state.home_url.lock() {
            home.clear();
        };
    }

    let window = tauri::window::WindowBuilder::new(app, WINDOW_LABEL)
        .title("星港 · 舰载娱乐系统")
        .inner_size(WIDTH, HEIGHT)
        .min_inner_size(480.0, 320.0)
        .decorations(false)
        .always_on_top(true)
        .resizable(true)
        .focused(true)
        .visible(true)
        .shadow(true)
        .center()
        .build()
        .map_err(|error| format!("无法创建舰载娱乐系统窗口：{error}"))?;

    // WebView2 requires all WebViews sharing a user data folder to use the
    // same environment options. Inherit the main window's additional browser
    // arguments (e.g. the QA CDP flag) so multiwebview creation succeeds.
    let extra_browser_args = app
        .config()
        .app
        .windows
        .iter()
        .find(|window| window.label == "main")
        .and_then(|window| window.additional_browser_args.clone());

    let app_for_navigation = app.clone();
    let mut content_builder = WebviewBuilder::new(
        CONTENT_LABEL,
        WebviewUrl::App("entertainment-start.html".into()),
    );
    if let Some(args) = &extra_browser_args {
        content_builder = content_builder.additional_browser_args(args);
    }
    let content_builder = content_builder
        .on_navigation(move |url| {
        let scheme = url.scheme();
        if !matches!(scheme, "http" | "https" | "about" | "tauri") {
            return false;
        }
        {
            let state = app_for_navigation.state::<EntertainmentState>();
            if let Ok(mut current) = state.current_url.lock() {
                *current = url.to_string();
            }
            state.loading.store(true, Ordering::SeqCst);
        }
        emit_state(&app_for_navigation, Some(url.to_string()), Some(true));
        true
    })
    .on_page_load({
        let app_for_load = app.clone();
        move |_webview, payload| {
            let loading = payload.event() == PageLoadEvent::Started;
            {
                let state = app_for_load.state::<EntertainmentState>();
                if let Ok(mut current) = state.current_url.lock() {
                    *current = payload.url().to_string();
                }
                state.loading.store(loading, Ordering::SeqCst);
            }
            emit_state(
                &app_for_load,
                Some(payload.url().to_string()),
                Some(loading),
            );
        }
        });

    let mut toolbar_builder = WebviewBuilder::new(
        TOOLBAR_LABEL,
        WebviewUrl::App("entertainment.html".into()),
    );
    if let Some(args) = &extra_browser_args {
        toolbar_builder = toolbar_builder.additional_browser_args(args);
    }
    let toolbar = match window.add_child(
        toolbar_builder,
        LogicalPosition::new(0.0, 0.0),
        LogicalSize::new(WIDTH, TOOLBAR_HEIGHT),
    ) {
        Ok(webview) => webview,
        Err(error) => {
            let _ = window.destroy();
            return Err(format!("无法创建娱乐系统工具栏：{error}"));
        }
    };

    if let Err(error) = window.add_child(
        content_builder,
        LogicalPosition::new(0.0, TOOLBAR_HEIGHT),
        LogicalSize::new(WIDTH, HEIGHT - TOOLBAR_HEIGHT),
    ) {
        let _ = window.destroy();
        return Err(format!("无法创建娱乐系统浏览器视图：{error}"));
    }

    // Remember the absolute URL of the local start page so the Home button
    // works in both the dev server and the packaged custom protocol.
    if let Ok(base) = toolbar.url() {
        if let Ok(home) = base.join("/entertainment-start.html") {
            if let Ok(mut slot) = app.state::<EntertainmentState>().home_url.lock() {
                *slot = home.to_string();
            }
        }
    }

    let app_for_events = app.clone();
    window.on_window_event(move |event| match event {
        WindowEvent::Focused(focused) => {
            {
                let state = app_for_events.state::<EntertainmentState>();
                if !state.locked.load(Ordering::SeqCst) {
                    state.toolbar_visible.store(*focused, Ordering::SeqCst);
                }
            }
            if let Some(win) = app_for_events.get_window(WINDOW_LABEL) {
                layout(&win, &app_for_events);
            }
            emit_state(&app_for_events, None, None);
        }
        WindowEvent::Resized(_) => {
            if let Some(win) = app_for_events.get_window(WINDOW_LABEL) {
                layout(&win, &app_for_events);
            }
        }
        WindowEvent::Destroyed => {
            let state = app_for_events.state::<EntertainmentState>();
            state.locked.store(false, Ordering::SeqCst);
            state.toolbar_visible.store(true, Ordering::SeqCst);
            state.loading.store(false, Ordering::SeqCst);
            if let Ok(mut url) = state.current_url.lock() {
                url.clear();
            };
            if let Ok(mut home) = state.home_url.lock() {
                home.clear();
            };
        }
        _ => {}
    });

    emit_state(app, None, None);
    let _ = window.set_focus();
    Ok(())
}

pub fn toggle_click_through(app: &AppHandle) -> Result<(), String> {
    let locked = app
        .state::<EntertainmentState>()
        .locked
        .load(Ordering::SeqCst);
    set_locked(app, !locked)
}

fn set_locked(app: &AppHandle, locked: bool) -> Result<(), String> {
    let window = app
        .get_window(WINDOW_LABEL)
        .ok_or_else(|| "舰载娱乐系统尚未打开".to_string())?;
    {
        let state = app.state::<EntertainmentState>();
        state.locked.store(locked, Ordering::SeqCst);
        // While locked the toolbar is always hidden; unlocking restores it.
        state.toolbar_visible.store(!locked, Ordering::SeqCst);
    }
    window
        .set_ignore_cursor_events(locked)
        .map_err(|error| format!("切换鼠标穿透失败：{error}"))?;
    layout(&window, app);
    if !locked {
        let _ = window.show();
        let _ = window.set_focus();
    }
    emit_state(app, None, None);
    Ok(())
}

fn normalize_url(input: &str) -> Result<Url, String> {
    let trimmed = input.trim();
    if trimmed.is_empty() {
        return Err("请输入网址".to_string());
    }
    let with_scheme = if trimmed.contains("://") {
        trimmed.to_string()
    } else {
        format!("https://{trimmed}")
    };
    let parsed = Url::parse(&with_scheme).map_err(|_| "网址格式无效".to_string())?;
    if !matches!(parsed.scheme(), "http" | "https") {
        return Err("只支持 http / https 网址".to_string());
    }
    Ok(parsed)
}

fn with_content<R: Send + 'static>(
    app: &AppHandle,
    f: impl FnOnce(PlatformWebview) -> R + Send + 'static,
) -> Result<R, String> {
    let webview = app
        .get_webview(CONTENT_LABEL)
        .ok_or_else(|| "舰载娱乐系统尚未打开".to_string())?;
    let (tx, rx) = mpsc::channel();
    webview
        .with_webview(move |platform| {
            let _ = tx.send(f(platform));
        })
        .map_err(|error| format!("WebView2 调用失败：{error}"))?;
    rx.recv_timeout(Duration::from_secs(10))
        .map_err(|_| "WebView2 响应超时".to_string())
}

// ---------------------------------------------------------------------------
// Tauri commands
// ---------------------------------------------------------------------------

#[tauri::command]
pub async fn open_entertainment(app: AppHandle) -> Result<(), String> {
    open_or_focus_entertainment(&app)
}

#[tauri::command]
pub async fn entertainment_toolbar_ready(app: AppHandle) -> Result<EntStatePayload, String> {
    if let Some(toolbar) = app.get_webview(TOOLBAR_LABEL) {
        if let Ok(base) = toolbar.url() {
            if let Ok(home) = base.join("/entertainment-start.html") {
                if let Ok(mut slot) = app.state::<EntertainmentState>().home_url.lock() {
                    *slot = home.to_string();
                }
            }
        }
    }
    Ok(current_payload(&app))
}

#[tauri::command]
pub async fn entertainment_get_state(app: AppHandle) -> Result<EntStatePayload, String> {
    Ok(current_payload(&app))
}

#[tauri::command]
pub async fn entertainment_navigate(app: AppHandle, url: String) -> Result<(), String> {
    let parsed = normalize_url(&url)?;
    let content = app
        .get_webview(CONTENT_LABEL)
        .ok_or_else(|| "舰载娱乐系统尚未打开".to_string())?;
    content
        .navigate(parsed)
        .map_err(|error| format!("无法打开网址：{error}"))
}

#[tauri::command]
pub async fn entertainment_back(app: AppHandle) -> Result<(), String> {
    with_content(&app, |platform| -> Result<(), String> {
        let core = unsafe {
            platform
                .controller()
                .CoreWebView2()
                .map_err(|error| format!("WebView2 不可用：{error}"))?
        };
        unsafe { core.GoBack().map_err(|error| format!("后退失败：{error}")) }
    })?
}

#[tauri::command]
pub async fn entertainment_forward(app: AppHandle) -> Result<(), String> {
    with_content(&app, |platform| -> Result<(), String> {
        let core = unsafe {
            platform
                .controller()
                .CoreWebView2()
                .map_err(|error| format!("WebView2 不可用：{error}"))?
        };
        unsafe {
            core.GoForward()
                .map_err(|error| format!("前进失败：{error}"))
        }
    })?
}

#[tauri::command]
pub async fn entertainment_reload(app: AppHandle) -> Result<(), String> {
    let content = app
        .get_webview(CONTENT_LABEL)
        .ok_or_else(|| "舰载娱乐系统尚未打开".to_string())?;
    content
        .reload()
        .map_err(|error| format!("刷新失败：{error}"))
}

#[tauri::command]
pub async fn entertainment_home(app: AppHandle) -> Result<(), String> {
    let mut home = app
        .state::<EntertainmentState>()
        .home_url
        .lock()
        .map(|v| v.clone())
        .unwrap_or_default();
    if home.is_empty() {
        if let Some(toolbar) = app.get_webview(TOOLBAR_LABEL) {
            if let Ok(base) = toolbar.url() {
                if let Ok(joined) = base.join("/entertainment-start.html") {
                    home = joined.to_string();
                    if let Ok(mut slot) = app.state::<EntertainmentState>().home_url.lock() {
                        *slot = home.clone();
                    }
                }
            }
        }
    }
    if home.is_empty() {
        return Err("起始页地址不可用".to_string());
    }
    let parsed = Url::parse(&home).map_err(|_| "起始页地址无效".to_string())?;
    let content = app
        .get_webview(CONTENT_LABEL)
        .ok_or_else(|| "舰载娱乐系统尚未打开".to_string())?;
    content
        .navigate(parsed)
        .map_err(|error| format!("无法打开起始页：{error}"))
}

#[tauri::command]
pub async fn entertainment_clear_cache(app: AppHandle) -> Result<(), String> {
    let (tx, rx) = mpsc::channel::<Result<(), String>>();
    let inner = with_content(&app, move |platform| -> Result<(), String> {
        let core = unsafe {
            platform
                .controller()
                .CoreWebView2()
                .map_err(|error| format!("WebView2 不可用：{error}"))?
        };
        unsafe {
            let profile = core
                .cast::<ICoreWebView2_13>()
                .map_err(|error| format!("WebView2 Profile 不可用：{error}"))?
                .Profile()
                .map_err(|error| format!("WebView2 Profile 不可用：{error}"))?;
            let profile2 = profile
                .cast::<ICoreWebView2Profile2>()
                .map_err(|error| format!("WebView2 Profile2 不可用：{error}"))?;
            // Only disk cache + Cache Storage: cookies, login state and
            // localStorage are deliberately kept.
            let kinds = COREWEBVIEW2_BROWSING_DATA_KINDS_DISK_CACHE
                | COREWEBVIEW2_BROWSING_DATA_KINDS_CACHE_STORAGE;
            let handler = ClearBrowsingDataCompletedHandler::create(Box::new(move |result| {
                let mapped: Result<(), String> =
                    result.map_err(|error| format!("清理缓存失败：{error}"));
                let _ = tx.send(mapped);
                Ok(())
            }));
            profile2
                .ClearBrowsingData(kinds, &handler)
                .map_err(|error| format!("清理缓存失败：{error}"))?;
        }
        Ok(())
    })?;
    inner?;
    match rx.recv_timeout(Duration::from_secs(15)) {
        Ok(result) => result,
        Err(_) => Err("清理缓存操作超时".to_string()),
    }
}

#[tauri::command]
pub async fn entertainment_toggle_lock(app: AppHandle) -> Result<EntStatePayload, String> {
    toggle_click_through(&app)?;
    Ok(current_payload(&app))
}

#[tauri::command]
pub fn entertainment_start_drag(window: Window) -> Result<(), String> {
    if window.label() != WINDOW_LABEL {
        return Err("仅娱乐系统窗口可拖动".to_string());
    }
    window
        .start_dragging()
        .map_err(|error| format!("无法拖动窗口：{error}"))
}

#[tauri::command]
pub fn entertainment_minimize(window: Window) -> Result<(), String> {
    if window.label() != WINDOW_LABEL {
        return Err("仅娱乐系统窗口可最小化".to_string());
    }
    window
        .minimize()
        .map_err(|error| format!("无法最小化窗口：{error}"))
}

#[tauri::command]
pub async fn entertainment_close(app: AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_window(WINDOW_LABEL) {
        window
            .destroy()
            .map_err(|error| format!("关闭娱乐系统失败：{error}"))?;
    }
    Ok(())
}
