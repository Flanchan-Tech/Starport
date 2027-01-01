//! Community localization (42Kit / 星际公民汉化组) download, verification,
//! backup, injection and restore for the Windows desktop build.
//!
//! Injection target: `<game root>\data\Localization\chinese_(simplified)\global.ini`
//! Config: `<game root>\user.cfg` → `g_language = chinese_(simplified)`
//! Backups + download cache live in the app data directory, never inside the
//! game folder.

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager};

use crate::game::resolve_game_root;
use crate::util::{
    check_game_running, file_mtime_ms, format_stamp, now_ms, read_cfg_value, sha256_bytes,
    sha256_file, strip_verbatim, write_atomic,
};

const LANGUAGE_KEY: &str = "g_language";
const AUDIO_KEY: &str = "g_languageAudio";
const LANGUAGE_VALUE: &str = "chinese_(simplified)";
const PROGRESS_EVENT: &str = "localization-progress";
const MAX_DOWNLOAD_BYTES: u64 = 48 * 1024 * 1024;
const MIN_LOCALIZATION_BYTES: usize = 5 * 1024 * 1024;
const MAX_BACKUPS: usize = 12;
const USER_AGENT: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36 Starport/0.7.2";

struct VariantDef {
    id: &'static str,
    name: &'static str,
    tagline: &'static str,
    description: &'static str,
    url: &'static str,
    fallback_url: &'static str,
    approx_size: u64,
    baseline_sha256: &'static str,
    tone: &'static str,
    recommended: bool,
}

/// Known files as observed on 2026-12-29. Sizes/hashes are only used to label
/// what is currently installed and to show an approximate download size; the
/// injector always accepts a newer upstream file after validating it.
const VARIANTS: [VariantDef; 4] = [
    VariantDef {
        id: "full",
        name: "完整汉化",
        tagline: "界面、物品、舰船名称全部中文化",
        description: "所有词条尽量翻译为中文，适合希望全程中文阅读的玩家。物品与载具名称也不再显示英文原名。",
        url: "https://ini.42kit.com/full/global.ini",
        fallback_url: "https://sczh.42kit.com/full/global.ini",
        approx_size: 10_805_239,
        baseline_sha256: "cbc120092b36e7f8f1c25db49c3ed6402306caf0a0e3fe92fce16ff96f4f9407",
        tone: "full",
        recommended: false,
    },
    VariantDef {
        id: "both",
        name: "双语汉化",
        tagline: "英文原名 + 中文译名（推荐）",
        description: "关键名称以「英文原名 / 中文译名」双语两行显示，既方便阅读，也方便按英文名查询攻略与交易网站。",
        url: "https://ini.42kit.com/both/global.ini",
        fallback_url: "https://sczh.42kit.com/both/global.ini",
        approx_size: 11_167_371,
        baseline_sha256: "de005d559bb4814adc60c8572be2162475f0ad71aaa19d9ae8540ed535c4095a",
        tone: "both",
        recommended: true,
    },
    VariantDef {
        id: "half",
        name: "半汉化",
        tagline: "界面 / 任务中文，物品与载具保留英文",
        description: "只翻译界面与任务文本，物品、载具、地点等专有名词保留英文原名，适合习惯英文检索的玩家。",
        url: "https://ini.42kit.com/half/global.ini",
        fallback_url: "https://sczh.42kit.com/half/global.ini",
        approx_size: 10_778_331,
        baseline_sha256: "06b096f201cd1dcdfaeafdf6c622173d1e8cbff013a7c169443c94677017fd9a",
        tone: "half",
        recommended: false,
    },
    VariantDef {
        id: "original",
        name: "英文原版",
        tagline: "恢复官方英文文本",
        description: "42Kit 整理的英文原版 global.ini，用于对照原文或想回到英文文本时使用；仍通过同一个语言通道加载。",
        url: "https://ini.42kit.com/orginal/global.ini",
        fallback_url: "https://sczh.42kit.com/orginal/global.ini",
        approx_size: 11_304_293,
        baseline_sha256: "2f95fad1bad4e2607015d470a1aebd1a8f724d815cab890e3a93be056d914424",
        tone: "original",
        recommended: false,
    },
];

fn variant_def(id: &str) -> Result<&'static VariantDef, String> {
    VARIANTS
        .iter()
        .find(|def| def.id == id)
        .ok_or_else(|| format!("未知的汉化版本：{id}"))
}

// ---------------------------------------------------------------------------
// Output shapes
// ---------------------------------------------------------------------------

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct VariantView {
    pub id: String,
    pub name: String,
    pub tagline: String,
    pub description: String,
    pub url: String,
    pub approx_size: u64,
    pub tone: String,
    pub recommended: bool,
    pub is_installed: bool,
    pub is_current: bool,
    pub cached: bool,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct BackupInfo {
    pub id: String,
    pub created_at_ms: u64,
    pub reason: String,
    pub label: String,
    pub installed_variant: Option<String>,
    pub installed_variant_name: Option<String>,
    pub global_existed: bool,
    pub global_variant_id: Option<String>,
    pub global_variant_name: Option<String>,
    pub global_size: u64,
    pub user_cfg_existed: bool,
    pub user_cfg_language: Option<String>,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct LastInstallRecord {
    pub variant_id: String,
    pub variant_name: String,
    pub sha256: String,
    pub size: u64,
    pub installed_at_ms: u64,
    pub root: String,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct LocalizationState {
    pub root: String,
    pub mode: String,
    pub game_running: bool,
    pub running_warning: Option<String>,
    pub user_cfg_path: String,
    pub user_cfg_exists: bool,
    pub user_cfg_language: Option<String>,
    pub user_cfg_audio_language: Option<String>,
    pub user_cfg_configured: bool,
    pub localization_path: String,
    pub localization_dir: String,
    pub localization_exists: bool,
    pub localization_size: u64,
    pub localization_modified_ms: Option<u64>,
    pub localization_sha256: Option<String>,
    pub localization_keys: Option<u32>,
    pub installed_variant: Option<String>,
    pub installed_variant_name: String,
    pub installed_variant_match: String,
    pub variants: Vec<VariantView>,
    pub backups: Vec<BackupInfo>,
    pub backup_dir: String,
    pub cache_dir: String,
    pub language_key: String,
    pub language_value: String,
    pub last_install: Option<LastInstallRecord>,
    pub notes: Vec<String>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct LocalizationResult {
    pub state: LocalizationState,
    pub action: String,
    pub variant_id: Option<String>,
    pub variant_name: Option<String>,
    pub used_cache: bool,
    pub source_note: Option<String>,
    pub sha256: Option<String>,
    pub size: u64,
    pub backup_id: String,
    pub restored_from: Option<String>,
    pub elapsed_ms: u64,
    pub message: String,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct ProgressPayload {
    variant: String,
    phase: String,
    downloaded: u64,
    total: Option<u64>,
    percent: Option<f64>,
    message: String,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct BackupFileRecord {
    kind: String,
    existed: bool,
    size: u64,
    sha256: Option<String>,
    backup_name: Option<String>,
    language: Option<String>,
    variant_id: Option<String>,
    variant_name: Option<String>,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct BackupManifest {
    id: String,
    created_at_ms: u64,
    reason: String,
    label: String,
    mode: String,
    root: String,
    installed_variant: Option<String>,
    installed_variant_name: Option<String>,
    files: Vec<BackupFileRecord>,
}

// ---------------------------------------------------------------------------
// Paths & helpers
// ---------------------------------------------------------------------------

struct Paths {
    cache_dir: PathBuf,
    backups_dir: PathBuf,
    state_dir: PathBuf,
}

fn app_paths(app: &AppHandle) -> Result<Paths, String> {
    let base = app
        .path()
        .app_data_dir()
        .map_err(|error| format!("无法定位应用数据目录：{error}"))?
        .join("game-tools")
        .join("localization");
    let cache_dir = base.join("cache");
    let backups_dir = base.join("backups");
    let state_dir = base.join("state");
    for dir in [&cache_dir, &backups_dir, &state_dir] {
        fs::create_dir_all(dir).map_err(|error| format!("无法创建目录 {}：{error}", dir.display()))?;
    }
    Ok(Paths {
        cache_dir,
        backups_dir,
        state_dir,
    })
}

fn root_key(root: &Path) -> String {
    let normalized = strip_verbatim(root).replace('/', "\\").to_lowercase();
    sha256_bytes(normalized.as_bytes())[..16].to_string()
}

fn localization_target(root: &Path) -> PathBuf {
    root.join("data")
        .join("Localization")
        .join(LANGUAGE_VALUE)
        .join("global.ini")
}

fn user_cfg_path(root: &Path) -> PathBuf {
    root.join("user.cfg")
}

fn mode_name(root: &Path) -> String {
    root.file_name()
        .map(|name| name.to_string_lossy().to_string())
        .unwrap_or_else(|| "UNKNOWN".to_string())
}

fn backup_name_for_kind(kind: &str) -> &'static str {
    match kind {
        "localization" => "global.ini.bak",
        _ => "user.cfg.bak",
    }
}

fn target_for_kind(root: &Path, kind: &str) -> Option<PathBuf> {
    match kind {
        "localization" => Some(localization_target(root)),
        "userCfg" => Some(user_cfg_path(root)),
        _ => None,
    }
}

fn count_ini_keys(text: &str) -> u32 {
    text.lines()
        .filter(|line| {
            let trimmed = line.trim_start_matches('\u{feff}').trim();
            !trimmed.is_empty() && !trimmed.starts_with('#') && !trimmed.starts_with(';') && trimmed.contains('=')
        })
        .count() as u32
}

/// Validate a downloaded localization file: large enough, no NUL bytes, valid
/// UTF-8, and a plausible number of `KEY=VALUE` lines.
fn validate_localization(bytes: &[u8]) -> Result<(u32, &str), String> {
    if bytes.len() < MIN_LOCALIZATION_BYTES {
        return Err(format!(
            "汉化文件过小（{} 字节），不像是有效的 global.ini",
            bytes.len()
        ));
    }
    if bytes.len() as u64 > MAX_DOWNLOAD_BYTES {
        return Err("汉化文件超过大小限制，已拒绝".to_string());
    }
    if bytes.contains(&0) {
        return Err("汉化文件包含 NUL 字节，可能不是文本文件".to_string());
    }
    let text = std::str::from_utf8(bytes).map_err(|_| "汉化文件不是有效的 UTF-8 文本".to_string())?;
    let text = text.strip_prefix('\u{feff}').unwrap_or(text);
    let keys = count_ini_keys(text);
    if keys < 30_000 {
        return Err(format!(
            "汉化文件键值数量异常（仅 {keys} 条），可能下载到了错误内容"
        ));
    }
    Ok((keys, text))
}

fn emit_progress(
    app: &AppHandle,
    variant: &str,
    phase: &str,
    downloaded: u64,
    total: Option<u64>,
    message: String,
) {
    let percent = total.and_then(|total| {
        if total > 0 {
            Some(((downloaded as f64 / total as f64) * 100.0).clamp(0.0, 100.0))
        } else {
            None
        }
    });
    let _ = app.emit(
        PROGRESS_EVENT,
        ProgressPayload {
            variant: variant.to_string(),
            phase: phase.to_string(),
            downloaded,
            total,
            percent,
            message,
        },
    );
}

fn read_record(paths: &Paths, key: &str) -> Option<LastInstallRecord> {
    let bytes = fs::read(paths.state_dir.join(format!("{key}.json"))).ok()?;
    serde_json::from_slice(&bytes).ok()
}

fn write_record(paths: &Paths, key: &str, record: &LastInstallRecord) -> Result<(), String> {
    let bytes = serde_json::to_vec_pretty(record).map_err(|error| format!("无法序列化安装记录：{error}"))?;
    write_atomic(&paths.state_dir.join(format!("{key}.json")), &bytes)
}

fn identify_installed(
    paths: &Paths,
    sha: Option<&str>,
    size: u64,
    record: Option<&LastInstallRecord>,
) -> (Option<&'static str>, &'static str) {
    if let (Some(record), Some(sha)) = (record, sha) {
        if record.sha256 == sha {
            if let Some(def) = VARIANTS.iter().find(|def| def.id == record.variant_id) {
                return (Some(def.id), "record");
            }
        }
    }
    if let Some(sha) = sha {
        for def in VARIANTS.iter() {
            let cache = paths.cache_dir.join(format!("{}.ini", def.id));
            if fs::metadata(&cache).map(|meta| meta.len() == size).unwrap_or(false) {
                if let Ok(cache_sha) = sha256_file(&cache) {
                    if cache_sha == sha {
                        return (Some(def.id), "cache");
                    }
                }
            }
        }
        for def in VARIANTS.iter() {
            if def.baseline_sha256 == sha {
                return (Some(def.id), "hash");
            }
        }
    }
    for def in VARIANTS.iter() {
        if def.approx_size == size {
            return (Some(def.id), "size");
        }
    }
    (None, "unknown")
}

fn variant_views(paths: &Paths, installed: Option<&str>, configured: bool) -> Vec<VariantView> {
    VARIANTS
        .iter()
        .map(|def| VariantView {
            id: def.id.to_string(),
            name: def.name.to_string(),
            tagline: def.tagline.to_string(),
            description: def.description.to_string(),
            url: def.url.to_string(),
            approx_size: def.approx_size,
            tone: def.tone.to_string(),
            recommended: def.recommended,
            is_installed: installed == Some(def.id),
            is_current: installed == Some(def.id) && configured,
            cached: paths.cache_dir.join(format!("{}.ini", def.id)).is_file(),
        })
        .collect()
}

// ---------------------------------------------------------------------------
// Backups
// ---------------------------------------------------------------------------

fn list_manifests(paths: &Paths, key: &str) -> Vec<BackupManifest> {
    let base = paths.backups_dir.join(key);
    let mut list = Vec::new();
    if let Ok(entries) = fs::read_dir(&base) {
        for entry in entries.flatten() {
            let path = entry.path();
            if !path.is_dir() {
                continue;
            }
            if let Ok(bytes) = fs::read(path.join("manifest.json")) {
                if let Ok(manifest) = serde_json::from_slice::<BackupManifest>(&bytes) {
                    list.push(manifest);
                }
            }
        }
    }
    list.sort_by(|a, b| {
        b.created_at_ms
            .cmp(&a.created_at_ms)
            .then_with(|| b.id.cmp(&a.id))
    });
    list
}

fn backup_info(manifest: &BackupManifest) -> BackupInfo {
    let global = manifest.files.iter().find(|file| file.kind == "localization");
    let cfg = manifest.files.iter().find(|file| file.kind == "userCfg");
    BackupInfo {
        id: manifest.id.clone(),
        created_at_ms: manifest.created_at_ms,
        reason: manifest.reason.clone(),
        label: manifest.label.clone(),
        installed_variant: manifest.installed_variant.clone(),
        installed_variant_name: manifest.installed_variant_name.clone(),
        global_existed: global.map(|file| file.existed).unwrap_or(false),
        global_variant_id: global.and_then(|file| file.variant_id.clone()),
        global_variant_name: global.and_then(|file| file.variant_name.clone()),
        global_size: global.map(|file| file.size).unwrap_or(0),
        user_cfg_existed: cfg.map(|file| file.existed).unwrap_or(false),
        user_cfg_language: cfg.and_then(|file| file.language.clone()),
    }
}

fn prune_backups(base: &Path, keep_id: &str) {
    let mut names: Vec<String> = Vec::new();
    if let Ok(entries) = fs::read_dir(base) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_dir() {
                if let Some(name) = path.file_name().map(|n| n.to_string_lossy().to_string()) {
                    names.push(name);
                }
            }
        }
    }
    names.sort_by(|a, b| b.cmp(a));
    for name in names.iter().skip(MAX_BACKUPS) {
        if name != keep_id {
            let _ = fs::remove_dir_all(base.join(name));
        }
    }
}

fn create_backup(
    paths: &Paths,
    root: &Path,
    key: &str,
    reason: &str,
    installed: Option<&VariantDef>,
    prune: bool,
) -> Result<BackupManifest, String> {
    let base = paths.backups_dir.join(key);
    fs::create_dir_all(&base).map_err(|error| format!("无法创建备份目录：{error}"))?;
    let mut id = format_stamp(now_ms());
    let mut attempt = 0u32;
    while base.join(&id).exists() {
        attempt += 1;
        if attempt > 30 {
            return Err("无法生成唯一的备份标识".to_string());
        }
        id = format!("{}-{attempt}", format_stamp(now_ms()));
    }
    let dir = base.join(&id);
    fs::create_dir_all(&dir).map_err(|error| format!("无法创建备份目录 {}：{error}", dir.display()))?;

    let mut files: Vec<BackupFileRecord> = Vec::new();

    let loc_target = localization_target(root);
    let mut loc_record = BackupFileRecord {
        kind: "localization".to_string(),
        existed: loc_target.is_file(),
        size: 0,
        sha256: None,
        backup_name: None,
        language: None,
        variant_id: None,
        variant_name: None,
    };
    if loc_record.existed {
        let name = backup_name_for_kind("localization").to_string();
        fs::copy(&loc_target, dir.join(&name))
            .map_err(|error| format!("备份现有 global.ini 失败：{error}"))?;
        loc_record.size = fs::metadata(&loc_target).map(|meta| meta.len()).unwrap_or(0);
        if let Ok(sha) = sha256_file(&loc_target) {
            let (variant, _) = identify_installed(paths, Some(&sha), loc_record.size, None);
            loc_record.variant_id = variant.map(|v| v.to_string());
            loc_record.variant_name = variant.and_then(|v| {
                VARIANTS
                    .iter()
                    .find(|def| def.id == v)
                    .map(|def| def.name.to_string())
            });
            loc_record.sha256 = Some(sha);
        }
        loc_record.backup_name = Some(name);
    }
    files.push(loc_record);

    let cfg_target = user_cfg_path(root);
    let mut cfg_record = BackupFileRecord {
        kind: "userCfg".to_string(),
        existed: cfg_target.is_file(),
        size: 0,
        sha256: None,
        backup_name: None,
        language: None,
        variant_id: None,
        variant_name: None,
    };
    if cfg_record.existed {
        let name = backup_name_for_kind("userCfg").to_string();
        fs::copy(&cfg_target, dir.join(&name)).map_err(|error| format!("备份 user.cfg 失败：{error}"))?;
        cfg_record.size = fs::metadata(&cfg_target).map(|meta| meta.len()).unwrap_or(0);
        if let Ok(sha) = sha256_file(&cfg_target) {
            cfg_record.sha256 = Some(sha);
        }
        let text = fs::read(&cfg_target)
            .map(|bytes| String::from_utf8_lossy(&bytes).to_string())
            .unwrap_or_default();
        cfg_record.language = read_cfg_value(&text, LANGUAGE_KEY);
        cfg_record.backup_name = Some(name);
    }
    files.push(cfg_record);

    let label = match reason {
        "install" => match installed {
            Some(def) => format!("注入「{}」前", def.name),
            None => "注入前".to_string(),
        },
        "before-restore" => "恢复备份前".to_string(),
        _ => "备份".to_string(),
    };
    let manifest = BackupManifest {
        id: id.clone(),
        created_at_ms: now_ms(),
        reason: reason.to_string(),
        label,
        mode: mode_name(root),
        root: strip_verbatim(root),
        installed_variant: installed.map(|def| def.id.to_string()),
        installed_variant_name: installed.map(|def| def.name.to_string()),
        files,
    };
    let bytes = serde_json::to_vec_pretty(&manifest)
        .map_err(|error| format!("无法序列化备份清单：{error}"))?;
    write_atomic(&dir.join("manifest.json"), &bytes)?;
    if prune {
        prune_backups(&base, &id);
    }
    Ok(manifest)
}

fn apply_manifest(root: &Path, backup_dir: &Path, manifest: &BackupManifest) -> Result<(), String> {
    for record in &manifest.files {
        let Some(target) = target_for_kind(root, &record.kind) else {
            continue;
        };
        if record.existed {
            let name = record
                .backup_name
                .clone()
                .unwrap_or_else(|| backup_name_for_kind(&record.kind).to_string());
            let backup_file = backup_dir.join(&name);
            let bytes = fs::read(&backup_file)
                .map_err(|error| format!("无法读取备份文件 {}：{error}", backup_file.display()))?;
            write_atomic(&target, &bytes)?;
        } else if target.exists() {
            fs::remove_file(&target)
                .map_err(|error| format!("无法移除 {}：{error}", target.display()))?;
        }
    }
    Ok(())
}

fn rollback_from_manifest(root: &Path, backup_dir: &Path, manifest: &BackupManifest) -> Vec<String> {
    let mut errors = Vec::new();
    if let Err(error) = apply_manifest(root, backup_dir, manifest) {
        errors.push(error);
    }
    errors
}

// ---------------------------------------------------------------------------
// user.cfg editing
// ---------------------------------------------------------------------------

/// Replace every `g_language` line with `<language_key> = <language_value>`, or
/// append one if none exists. Other lines, comments, key case and line endings
/// are preserved. `g_languageAudio` is never touched.
fn ensure_language_line(text: &str, language: &str) -> (String, bool) {
    let mut out = String::with_capacity(text.len() + 48);
    let mut changed = false;
    let eol = if text.contains("\r\n") { "\r\n" } else { "\n" };
    let mut found = false;
    for segment in text.split_inclusive('\n') {
        let (body, ending) = if let Some(body) = segment.strip_suffix("\r\n") {
            (body, "\r\n")
        } else if let Some(body) = segment.strip_suffix('\n') {
            (body, "\n")
        } else {
            (segment, "")
        };
        let trimmed = body.trim();
        let mut replaced = false;
        if !trimmed.is_empty()
            && !trimmed.starts_with('#')
            && !trimmed.starts_with(';')
            && !trimmed.starts_with("//")
        {
            if let Some((key, _)) = trimmed.split_once('=') {
                if key.trim().eq_ignore_ascii_case(LANGUAGE_KEY) {
                    let canonical = format!("{LANGUAGE_KEY} = {language}");
                    if body != canonical {
                        changed = true;
                    }
                    out.push_str(&canonical);
                    out.push_str(ending);
                    found = true;
                    replaced = true;
                }
            }
        }
        if !replaced {
            out.push_str(segment);
        }
    }
    if !found {
        if !out.is_empty() && !out.ends_with('\n') {
            out.push_str(eol);
        }
        out.push_str(LANGUAGE_KEY);
        out.push_str(" = ");
        out.push_str(language);
        if text.is_empty() || text.ends_with('\n') {
            out.push_str(eol);
        }
        changed = true;
    }
    (out, changed)
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

fn build_state(app: &AppHandle, root_input: &str) -> Result<LocalizationState, String> {
    let root = resolve_game_root(root_input)?;
    let paths = app_paths(app)?;
    let key = root_key(&root);
    let (game_running, running_warning) = check_game_running();

    let cfg_path = user_cfg_path(&root);
    let cfg_exists = cfg_path.is_file();
    let cfg_text = fs::read(&cfg_path)
        .map(|bytes| String::from_utf8_lossy(&bytes).to_string())
        .unwrap_or_default();
    let cfg_language = read_cfg_value(&cfg_text, LANGUAGE_KEY);
    let cfg_audio = read_cfg_value(&cfg_text, AUDIO_KEY);
    let configured = cfg_language.as_deref() == Some(LANGUAGE_VALUE);

    let target = localization_target(&root);
    let exists = target.is_file();
    let mut size = 0u64;
    let mut modified_ms = None;
    let mut sha: Option<String> = None;
    let mut keys: Option<u32> = None;
    if exists {
        if let Ok(meta) = fs::metadata(&target) {
            size = meta.len();
            modified_ms = file_mtime_ms(&meta);
        }
        if let Ok(value) = sha256_file(&target) {
            sha = Some(value);
        }
        if let Ok(bytes) = fs::read(&target) {
            let text = String::from_utf8_lossy(&bytes);
            let text = text.strip_prefix('\u{feff}').unwrap_or(&text);
            keys = Some(count_ini_keys(text));
        }
    }

    let record = read_record(&paths, &key);
    let (installed_variant, matched) = if exists {
        identify_installed(&paths, sha.as_deref(), size, record.as_ref())
    } else {
        (None, "missing")
    };
    let installed_variant_name = installed_variant
        .and_then(|id| VARIANTS.iter().find(|def| def.id == id).map(|def| def.name.to_string()))
        .unwrap_or_else(|| "自定义 / 其他版本".to_string());
    let backups: Vec<BackupInfo> = list_manifests(&paths, &key).iter().map(backup_info).collect();

    Ok(LocalizationState {
        root: strip_verbatim(&root),
        mode: mode_name(&root),
        game_running,
        running_warning,
        user_cfg_path: strip_verbatim(&cfg_path),
        user_cfg_exists: cfg_exists,
        user_cfg_language: cfg_language,
        user_cfg_audio_language: cfg_audio,
        user_cfg_configured: configured,
        localization_path: strip_verbatim(&target),
        localization_dir: strip_verbatim(&target.parent().unwrap_or(Path::new(""))),
        localization_exists: exists,
        localization_size: size,
        localization_modified_ms: modified_ms,
        localization_sha256: sha,
        localization_keys: keys,
        installed_variant: installed_variant.map(|value| value.to_string()),
        installed_variant_name,
        installed_variant_match: matched.to_string(),
        variants: variant_views(&paths, installed_variant, configured),
        backups,
        backup_dir: strip_verbatim(&paths.backups_dir.join(&key)),
        cache_dir: strip_verbatim(&paths.cache_dir),
        language_key: LANGUAGE_KEY.to_string(),
        language_value: LANGUAGE_VALUE.to_string(),
        last_install: record,
        notes: vec![
            "注入位置：<游戏目录>\\data\\Localization\\chinese_(simplified)\\global.ini；配置文件：<游戏目录>\\user.cfg 的 g_language 项（不会修改 g_languageAudio）。".to_string(),
            "汉化文件来自 42Kit（星际公民汉化组），下载后会在本机校验大小、UTF-8 编码与键值数量；上游更新后以服务器最新文件为准。".to_string(),
            "注入前会自动备份现有 global.ini 与 user.cfg 到应用数据目录，可随时恢复；恢复操作也会先保存当前状态。".to_string(),
            "请先完全关闭游戏再注入或恢复；使用启动器校验文件后可能需要重新注入。".to_string(),
        ],
    })
}

#[tauri::command]
pub async fn get_localization_state(app: AppHandle, root: String) -> Result<LocalizationState, String> {
    tauri::async_runtime::spawn_blocking(move || build_state(&app, &root))
        .await
        .map_err(|error| format!("读取汉化状态的后台任务失败：{error}"))?
}

// ---------------------------------------------------------------------------
// Download
// ---------------------------------------------------------------------------

struct Downloaded {
    bytes: Vec<u8>,
    used_cache: bool,
    sha256: String,
    keys: u32,
    source_note: Option<String>,
}

fn host_of(url: &str) -> String {
    url.trim_start_matches("https://")
        .trim_start_matches("http://")
        .split('/')
        .next()
        .unwrap_or(url)
        .to_string()
}

async fn obtain_variant(
    app: &AppHandle,
    paths: &Paths,
    def: &VariantDef,
) -> Result<Downloaded, String> {
    let cache_path = paths.cache_dir.join(format!("{}.ini", def.id));
    let cached: Option<Vec<u8>> = fs::read(&cache_path)
        .ok()
        .filter(|bytes| validate_localization(bytes).is_ok());

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(300))
        .connect_timeout(Duration::from_secs(20))
        .user_agent(USER_AGENT)
        .build()
        .map_err(|error| format!("无法初始化下载客户端：{error}"))?;

    if let Some(bytes) = &cached {
        emit_progress(
            app,
            def.id,
            "checking",
            0,
            Some(bytes.len() as u64),
            "检查本地缓存与服务器版本…".to_string(),
        );
        let head = client
            .head(def.url)
            .timeout(Duration::from_secs(20))
            .send()
            .await;
        if let Ok(response) = head {
            // reqwest's `content_length()` on a HEAD response can report 0
            // (empty body) even though the server sent Content-Length, so read
            // the header explicitly for the cache freshness check.
            let remote_len = response
                .headers()
                .get(reqwest::header::CONTENT_LENGTH)
                .and_then(|value| value.to_str().ok())
                .and_then(|value| value.trim().parse::<u64>().ok());
            if response.status().is_success() && remote_len == Some(bytes.len() as u64) {
                let (keys, _) = validate_localization(bytes)?;
                let sha = sha256_bytes(bytes);
                return Ok(Downloaded {
                    bytes: bytes.clone(),
                    used_cache: true,
                    sha256: sha,
                    keys,
                    source_note: Some("服务器文件大小与本地缓存一致，已复用缓存".to_string()),
                });
            }
        }
    }

    let mut errors: Vec<String> = Vec::new();
    for url in [def.url, def.fallback_url] {
        emit_progress(
            app,
            def.id,
            "download",
            0,
            None,
            format!("正在连接 {} 下载「{}」…", host_of(url), def.name),
        );
        let response = match client.get(url).send().await {
            Ok(response) => response,
            Err(error) => {
                errors.push(format!("{url}：{error}"));
                continue;
            }
        };
        let status = response.status();
        if !status.is_success() {
            errors.push(format!("{url}：HTTP {status}"));
            continue;
        }
        let total = response.content_length();
        let mut response = response;
        let mut bytes: Vec<u8> = Vec::with_capacity(total.unwrap_or(0).min(24 * 1024 * 1024) as usize);
        let mut last_emit = Instant::now();
        let mut failure: Option<String> = None;
        loop {
            match response.chunk().await {
                Ok(Some(chunk)) => {
                    bytes.extend_from_slice(&chunk);
                    if bytes.len() as u64 > MAX_DOWNLOAD_BYTES {
                        failure = Some("下载内容超过大小限制，已中止".to_string());
                        break;
                    }
                    let done = total.map(|total| bytes.len() as u64 >= total).unwrap_or(false);
                    if last_emit.elapsed() >= Duration::from_millis(150) || done {
                        emit_progress(
                            app,
                            def.id,
                            "download",
                            bytes.len() as u64,
                            total,
                            format!("正在下载「{}」… {:.1} MB", def.name, bytes.len() as f64 / 1_048_576.0),
                        );
                        last_emit = Instant::now();
                    }
                }
                Ok(None) => break,
                Err(error) => {
                    failure = Some(format!("下载中断：{error}"));
                    break;
                }
            }
        }
        if let Some(error) = failure {
            errors.push(format!("{url}：{error}"));
            continue;
        }
        let validation = validate_localization(&bytes);
        let (keys, _) = match validation {
            Ok(value) => value,
            Err(error) => {
                errors.push(format!("{url}：{error}"));
                continue;
            }
        };
        let sha = sha256_bytes(&bytes);
        if let Err(error) = write_atomic(&cache_path, &bytes) {
            // Cache write failure is not fatal as long as injection can proceed.
            errors.push(format!("缓存写入失败：{error}"));
        }
        emit_progress(
            app,
            def.id,
            "verify",
            bytes.len() as u64,
            Some(bytes.len() as u64),
            format!("校验通过 · {} 条键值 · SHA-256 {}…", keys, &sha[..12]),
        );
        return Ok(Downloaded {
            bytes,
            used_cache: false,
            sha256: sha,
            keys,
            source_note: Some(format!("已从 {} 下载并校验", host_of(url))),
        });
    }

    if let Some(bytes) = cached {
        let (keys, _) = validate_localization(&bytes)?;
        let sha = sha256_bytes(&bytes);
        emit_progress(
            app,
            def.id,
            "verify",
            bytes.len() as u64,
            Some(bytes.len() as u64),
            "下载失败，改用本地缓存".to_string(),
        );
        return Ok(Downloaded {
            bytes,
            used_cache: true,
            sha256: sha,
            keys,
            source_note: Some(format!(
                "下载失败，已改用本地缓存；{}",
                errors.join("；")
            )),
        });
    }

    Err(format!(
        "下载汉化失败，请检查网络后重试。{}",
        if errors.is_empty() {
            String::new()
        } else {
            format!("（{}）", errors.join("；"))
        }
    ))
}

// ---------------------------------------------------------------------------
// Install / restore
// ---------------------------------------------------------------------------

static BUSY: AtomicBool = AtomicBool::new(false);

struct BusyGuard;

impl BusyGuard {
    fn acquire() -> Result<Self, String> {
        if BUSY
            .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
            .is_err()
        {
            return Err("已有汉化任务正在执行，请稍候。".to_string());
        }
        Ok(BusyGuard)
    }
}

impl Drop for BusyGuard {
    fn drop(&mut self) {
        BUSY.store(false, Ordering::SeqCst);
    }
}

#[tauri::command]
pub async fn install_localization(
    app: AppHandle,
    root: String,
    variant: String,
) -> Result<LocalizationResult, String> {
    let started = Instant::now();
    let _guard = BusyGuard::acquire()?;
    let result = install_inner(&app, &root, &variant, started).await;
    if let Err(error) = &result {
        emit_progress(&app, &variant, "error", 0, None, error.clone());
    }
    result
}

async fn install_inner(
    app: &AppHandle,
    root_input: &str,
    variant_id: &str,
    started: Instant,
) -> Result<LocalizationResult, String> {
    let root = resolve_game_root(root_input)?;
    let paths = app_paths(app)?;
    let def = variant_def(variant_id)?;
    let key = root_key(&root);

    let (running, warning) = check_game_running();
    if running {
        return Err("检测到 Star Citizen 正在运行。请先完全关闭游戏（包括后台进程），再注入汉化。".to_string());
    }
    if let Some(warning) = warning {
        emit_progress(app, def.id, "checking", 0, None, warning);
    }

    emit_progress(
        app,
        def.id,
        "checking",
        0,
        None,
        format!("准备注入「{}」，检查 42Kit 源与本地缓存…", def.name),
    );
    let downloaded = obtain_variant(app, &paths, def).await?;

    emit_progress(
        app,
        def.id,
        "backup",
        downloaded.bytes.len() as u64,
        Some(downloaded.bytes.len() as u64),
        "备份现有 global.ini 与 user.cfg…".to_string(),
    );
    let manifest = create_backup(&paths, &root, &key, "install", Some(def), true)?;
    let backup_dir = paths.backups_dir.join(&key).join(&manifest.id);

    let target = localization_target(&root);
    emit_progress(
        app,
        def.id,
        "write",
        0,
        Some(downloaded.bytes.len() as u64),
        format!("写入 {}…", strip_verbatim(&target)),
    );
    if let Err(error) = write_atomic(&target, &downloaded.bytes) {
        let rollback = rollback_from_manifest(&root, &backup_dir, &manifest);
        return Err(with_rollback(format!("写入 global.ini 失败：{error}"), rollback));
    }

    emit_progress(
        app,
        def.id,
        "config",
        0,
        None,
        "更新 user.cfg 的语言配置…".to_string(),
    );
    let cfg_path = user_cfg_path(&root);
    let existing_bytes = fs::read(&cfg_path).unwrap_or_default();
    let had_bom = existing_bytes.starts_with(&[0xEF, 0xBB, 0xBF]);
    let stripped = if had_bom { &existing_bytes[3..] } else { &existing_bytes[..] };
    let existing_text = match std::str::from_utf8(stripped) {
        Ok(text) => text,
        Err(_) => {
            let rollback = rollback_from_manifest(&root, &backup_dir, &manifest);
            return Err(with_rollback(
                "user.cfg 不是 UTF-8 文本，已中止修改配置并回滚 global.ini。".to_string(),
                rollback,
            ));
        }
    };
    let (updated_text, changed) = ensure_language_line(existing_text, LANGUAGE_VALUE);
    if changed {
        let mut out_bytes = Vec::with_capacity(updated_text.len() + 3);
        if had_bom {
            out_bytes.extend_from_slice(&[0xEF, 0xBB, 0xBF]);
        }
        out_bytes.extend_from_slice(updated_text.as_bytes());
        if let Err(error) = write_atomic(&cfg_path, &out_bytes) {
            let rollback = rollback_from_manifest(&root, &backup_dir, &manifest);
            return Err(with_rollback(format!("更新 user.cfg 失败：{error}"), rollback));
        }
    }

    let record = LastInstallRecord {
        variant_id: def.id.to_string(),
        variant_name: def.name.to_string(),
        sha256: downloaded.sha256.clone(),
        size: downloaded.bytes.len() as u64,
        installed_at_ms: now_ms(),
        root: strip_verbatim(&root),
    };
    let _ = write_record(&paths, &key, &record);

    emit_progress(
        app,
        def.id,
        "done",
        downloaded.bytes.len() as u64,
        Some(downloaded.bytes.len() as u64),
        format!("已注入「{}」并写入 user.cfg", def.name),
    );
    let state = build_state(app, &strip_verbatim(&root))?;
    Ok(LocalizationResult {
        state,
        action: "install".to_string(),
        variant_id: Some(def.id.to_string()),
        variant_name: Some(def.name.to_string()),
        used_cache: downloaded.used_cache,
        source_note: downloaded.source_note,
        sha256: Some(downloaded.sha256),
        size: downloaded.bytes.len() as u64,
        backup_id: manifest.id.clone(),
        restored_from: None,
        elapsed_ms: started.elapsed().as_millis() as u64,
        message: format!(
            "已注入「{}」（{} 条键值）并更新 user.cfg{}。",
            def.name,
            downloaded.keys,
            if downloaded.used_cache { "；使用本地缓存" } else { "" }
        ),
    })
}

fn with_rollback(message: String, rollback: Vec<String>) -> String {
    if rollback.is_empty() {
        format!("{message}（已回滚到注入前状态）")
    } else {
        format!("{message}（回滚时遇到问题：{}）", rollback.join("；"))
    }
}

#[tauri::command]
pub async fn restore_localization_backup(
    app: AppHandle,
    root: String,
    backup_id: Option<String>,
) -> Result<LocalizationResult, String> {
    let started = Instant::now();
    let _guard = BusyGuard::acquire()?;
    let result = restore_inner(&app, &root, backup_id, started);
    result
}

fn restore_inner(
    app: &AppHandle,
    root_input: &str,
    backup_id: Option<String>,
    started: Instant,
) -> Result<LocalizationResult, String> {
    let root = resolve_game_root(root_input)?;
    let paths = app_paths(app)?;
    let key = root_key(&root);

    let (running, _) = check_game_running();
    if running {
        return Err("检测到 Star Citizen 正在运行。请先完全关闭游戏后再恢复汉化备份。".to_string());
    }

    let manifests = list_manifests(&paths, &key);
    if manifests.is_empty() {
        return Err("还没有可恢复的备份。注入汉化时会自动创建备份。".to_string());
    }
    let chosen = match &backup_id {
        Some(id) => {
            if id.is_empty()
                || id.len() > 80
                || !id
                    .chars()
                    .all(|ch| ch.is_ascii_alphanumeric() || ch == '-' || ch == '_')
            {
                return Err("备份标识无效".to_string());
            }
            manifests
                .iter()
                .find(|manifest| manifest.id == *id)
                .cloned()
                .ok_or_else(|| format!("未找到备份：{id}"))?
        }
        None => manifests[0].clone(),
    };
    let chosen_dir = paths.backups_dir.join(&key).join(&chosen.id);
    if !chosen_dir.is_dir() {
        return Err("备份文件已不存在，无法恢复".to_string());
    }

    let snapshot = create_backup(&paths, &root, &key, "before-restore", None, false)?;
    let snapshot_dir = paths.backups_dir.join(&key).join(&snapshot.id);

    if let Err(error) = apply_manifest(&root, &chosen_dir, &chosen) {
        let rollback = rollback_from_manifest(&root, &snapshot_dir, &snapshot);
        return Err(with_rollback(format!("恢复备份失败：{error}"), rollback));
    }

    // Drop the cached install record so variant detection falls back to
    // hashing / size heuristics after a restore.
    let _ = fs::remove_file(paths.state_dir.join(format!("{key}.json")));

    let state = build_state(app, &strip_verbatim(&root))?;
    Ok(LocalizationResult {
        message: format!("已恢复备份 {}（{}）。恢复前的状态已另存为备份。", chosen.id, chosen.label),
        action: "restore".to_string(),
        variant_id: None,
        variant_name: None,
        used_cache: false,
        source_note: None,
        sha256: None,
        size: 0,
        backup_id: snapshot.id,
        restored_from: Some(chosen.id),
        elapsed_ms: started.elapsed().as_millis() as u64,
        state,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn edits_language_line_and_preserves_other_settings() {
        let input = "g_languageAudio = english\n# keep me\nr_DisplayInfo = 1\n";
        let (out, changed) = ensure_language_line(input, "chinese_(simplified)");
        assert!(changed);
        assert_eq!(
            out,
            "g_languageAudio = english\n# keep me\nr_DisplayInfo = 1\ng_language = chinese_(simplified)\n"
        );
        assert_eq!(read_cfg_value(&out, "g_languageAudio").as_deref(), Some("english"));
        // Applying again is a no-op.
        let (again, changed_again) = ensure_language_line(&out, "chinese_(simplified)");
        assert!(!changed_again);
        assert_eq!(again, out);
    }

    #[test]
    fn replaces_existing_language_line_and_keeps_crlf() {
        let input = "g_language = english\r\ng_languageAudio = english\r\n";
        let (out, changed) = ensure_language_line(input, "chinese_(simplified)");
        assert!(changed);
        assert_eq!(
            out,
            "g_language = chinese_(simplified)\r\ng_languageAudio = english\r\n"
        );
        // g_languageAudio must never be treated as g_language.
        assert_eq!(read_cfg_value(&out, "g_languageAudio").as_deref(), Some("english"));
    }

    #[test]
    fn validates_localization_shape() {
        assert!(validate_localization(b"short").is_err());
        let big = {
            let mut value = vec![0xEF, 0xBB, 0xBF];
            for i in 0..40_000 {
                value.extend_from_slice(format!("K{i}=").as_bytes());
                value.extend_from_slice(&vec![b'a'; 140]);
                value.push(b'\n');
            }
            value
        };
        let (keys, _) = validate_localization(&big).unwrap();
        assert_eq!(keys, 40_000);
    }
}
