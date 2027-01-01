//! Safe whitelist-based reading / editing of a small set of Star Citizen
//! `user.cfg` settings.
//!
//! Only the keys listed in `SETTINGS` can be touched. All other lines —
//! comments, `g_language`, `g_languageAudio`, unknown CVars — are preserved
//! byte-for-byte (including BOM and CRLF). Every write requires an explicit
//! preview + backup and is refused while Star Citizen is running.

use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Instant;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

use crate::game::resolve_game_root;
use crate::util::{
    check_game_running, file_mtime_ms, format_stamp, now_ms, sha256_bytes, sha256_file,
    strip_verbatim, write_atomic,
};

const MAX_BACKUPS: usize = 15;

struct SettingDef {
    key: &'static str,
    label: &'static str,
    description: &'static str,
    group: &'static str,
    kind: &'static str,
    options: &'static [(&'static str, &'static str)],
    min: Option<f64>,
    max: Option<f64>,
    step: Option<f64>,
    unit: Option<&'static str>,
    hint: Option<&'static str>,
}

const SETTINGS: [SettingDef; 11] = [
    SettingDef {
        key: "r_DisplayInfo",
        label: "性能信息叠加",
        description: "在画面上叠加 FPS / 帧时间等性能信息；0 关闭，3 显示最详细的调试信息。",
        group: "显示与性能",
        kind: "select",
        options: &[
            ("0", "关闭"),
            ("1", "基础信息"),
            ("2", "增强信息"),
            ("3", "详细调试信息"),
        ],
        min: None,
        max: None,
        step: None,
        unit: None,
        hint: Some("仅影响信息叠加显示，不改变画质。"),
    },
    SettingDef {
        key: "r_VSync",
        label: "垂直同步",
        description: "让帧输出与显示器刷新同步，减少画面撕裂；开启可能增加输入延迟。",
        group: "显示与性能",
        kind: "toggle",
        options: &[],
        min: None,
        max: None,
        step: None,
        unit: None,
        hint: None,
    },
    SettingDef {
        key: "sys_MaxFPS",
        label: "最大帧率",
        description: "限制最大 FPS，降低显卡负载与发热；0 表示不限制。",
        group: "显示与性能",
        kind: "number",
        options: &[],
        min: Some(0.0),
        max: Some(300.0),
        step: Some(1.0),
        unit: Some("FPS"),
        hint: Some("部分版本需重启游戏或在游戏内重新确认后生效。"),
    },
    SettingDef {
        key: "r_MotionBlur",
        label: "运动模糊",
        description: "关闭后快速转视角更清晰，并减少部分 GPU 负载。",
        group: "画面效果",
        kind: "toggle",
        options: &[],
        min: None,
        max: None,
        step: None,
        unit: None,
        hint: None,
    },
    SettingDef {
        key: "r_Sharpening",
        label: "画面锐化",
        description: "画面锐化强度，范围 0–1；社区常用 0.2–0.5，0 表示关闭。",
        group: "画面效果",
        kind: "number",
        options: &[],
        min: Some(0.0),
        max: Some(1.0),
        step: Some(0.05),
        unit: None,
        hint: None,
    },
    SettingDef {
        key: "r_SSDO",
        label: "屏幕空间方向光遮蔽（SSDO）",
        description: "关闭可提升帧率，但环境阴影层次会减少。",
        group: "画面效果",
        kind: "toggle",
        options: &[],
        min: None,
        max: None,
        step: None,
        unit: None,
        hint: Some("部分游戏版本可能忽略该项。"),
    },
    SettingDef {
        key: "r_DepthOfField",
        label: "景深",
        description: "关闭可避免远近景模糊，让画面更清晰。",
        group: "画面效果",
        kind: "toggle",
        options: &[],
        min: None,
        max: None,
        step: None,
        unit: None,
        hint: None,
    },
    SettingDef {
        key: "r_Fullscreen",
        label: "独占全屏",
        description: "独占全屏模式（0 关闭 / 1 开启），与无边框窗口二选一。",
        group: "显示模式",
        kind: "toggle",
        options: &[],
        min: None,
        max: None,
        step: None,
        unit: None,
        hint: Some("修改显示模式前请确认显示器的分辨率与刷新率支持。"),
    },
    SettingDef {
        key: "r_FullscreenWindow",
        label: "无边框窗口",
        description: "窗口化全屏（0 关闭 / 1 开启），便于 Alt+Tab 与多显示器使用。",
        group: "显示模式",
        kind: "toggle",
        options: &[],
        min: None,
        max: None,
        step: None,
        unit: None,
        hint: Some("与独占全屏同时为 1 时可能导致显示模式异常。"),
    },
    SettingDef {
        key: "r_Width",
        label: "渲染宽度",
        description: "渲染分辨率宽度（像素）。",
        group: "分辨率",
        kind: "number",
        options: &[],
        min: Some(1024.0),
        max: Some(7680.0),
        step: Some(1.0),
        unit: Some("px"),
        hint: Some("仅在窗口 / 全屏模式下生效，请勿超过显示器支持的分辨率。"),
    },
    SettingDef {
        key: "r_Height",
        label: "渲染高度",
        description: "渲染分辨率高度（像素）。",
        group: "分辨率",
        kind: "number",
        options: &[],
        min: Some(576.0),
        max: Some(4320.0),
        step: Some(1.0),
        unit: Some("px"),
        hint: Some("与宽度需匹配显示器比例；不建议随意修改。"),
    },
];

// ---------------------------------------------------------------------------
// Output shapes
// ---------------------------------------------------------------------------

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct SettingOptionView {
    pub value: String,
    pub label: String,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct SettingItem {
    pub key: String,
    pub label: String,
    pub description: String,
    pub group: String,
    pub kind: String,
    pub options: Vec<SettingOptionView>,
    pub min: Option<f64>,
    pub max: Option<f64>,
    pub step: Option<f64>,
    pub unit: Option<String>,
    pub hint: Option<String>,
    /// `None` means the key is absent from user.cfg (game default applies).
    pub value: Option<String>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct SettingsBackupInfo {
    pub id: String,
    pub created_at_ms: u64,
    pub reason: String,
    pub label: String,
    pub file_existed: bool,
    pub size: u64,
    pub sha256: Option<String>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct GameSettingsState {
    pub root: String,
    pub mode: String,
    pub game_running: bool,
    pub running_warning: Option<String>,
    pub user_cfg_path: String,
    pub user_cfg_exists: bool,
    pub file_size: u64,
    pub modified_ms: Option<u64>,
    pub settings: Vec<SettingItem>,
    pub backups: Vec<SettingsBackupInfo>,
    pub backup_dir: String,
    pub unmanaged_line_count: u32,
    pub notes: Vec<String>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct SettingChange {
    pub key: String,
    pub label: String,
    pub old_value: Option<String>,
    pub new_value: Option<String>,
    pub old_line: Option<String>,
    pub new_line: Option<String>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct SettingsPreview {
    pub changes: Vec<SettingChange>,
    pub warnings: Vec<String>,
    pub file_existed: bool,
    pub summary: String,
    pub unmanaged_line_count: u32,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct SettingsActionResult {
    pub state: GameSettingsState,
    pub backup_id: String,
    pub changes: Vec<SettingChange>,
    pub restored_from: Option<String>,
    pub message: String,
    pub elapsed_ms: u64,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct SettingsBackupManifest {
    id: String,
    created_at_ms: u64,
    reason: String,
    label: String,
    file_existed: bool,
    size: u64,
    sha256: Option<String>,
}

// ---------------------------------------------------------------------------
// Pure text processing
// ---------------------------------------------------------------------------

fn def_by_key(key: &str) -> Option<&'static SettingDef> {
    SETTINGS.iter().find(|def| def.key.eq_ignore_ascii_case(key))
}

fn validate_setting_value(def: &SettingDef, raw: &str) -> Result<String, String> {
    let value = raw.trim();
    match def.kind {
        "toggle" => match value {
            "0" | "1" => Ok(value.to_string()),
            _ => Err(format!("「{}」只能是 0 或 1", def.label)),
        },
        "select" => {
            if def.options.iter().any(|(v, _)| *v == value) {
                Ok(value.to_string())
            } else {
                Err(format!("「{}」的取值无效：{value}", def.label))
            }
        }
        "number" => {
            let parsed: f64 = value
                .parse()
                .map_err(|_| format!("「{}」不是有效数字：{value}", def.label))?;
            if !parsed.is_finite() {
                return Err(format!("「{}」必须是有限数字", def.label));
            }
            if let Some(min) = def.min {
                if parsed < min {
                    return Err(format!("「{}」不能小于 {min}", def.label));
                }
            }
            if let Some(max) = def.max {
                if parsed > max {
                    return Err(format!("「{}」不能大于 {max}", def.label));
                }
            }
            let step = def.step.unwrap_or(1.0);
            if step >= 1.0 {
                if (parsed - parsed.round()).abs() > 1e-6 {
                    return Err(format!("「{}」必须是整数", def.label));
                }
                Ok(format!("{}", parsed.round() as i64))
            } else {
                let steps = (parsed / step).round();
                if (parsed - steps * step).abs() > 1e-6 {
                    return Err(format!("「{}」需要是 {step} 的倍数", def.label));
                }
                let rounded = (parsed * 100.0).round() / 100.0;
                let text = format!("{rounded:.2}");
                let text = text.trim_end_matches('0').trim_end_matches('.').to_string();
                Ok(if text.is_empty() { "0".to_string() } else { text })
            }
        }
        _ => Ok(value.to_string()),
    }
}

fn normalize_updates(
    updates: &BTreeMap<String, Option<String>>,
) -> Result<BTreeMap<&'static str, Option<String>>, String> {
    let mut normalized = BTreeMap::new();
    for (key, value) in updates {
        let def = SETTINGS
            .iter()
            .find(|def| def.key == key)
            .ok_or_else(|| format!("不支持的设置项：{key}"))?;
        let normalized_value = match value {
            Some(raw) => Some(validate_setting_value(def, raw)?),
            None => None,
        };
        normalized.insert(def.key, normalized_value);
    }
    Ok(normalized)
}

fn strip_eol(segment: &str) -> (&str, &str) {
    if let Some(body) = segment.strip_suffix("\r\n") {
        (body, "\r\n")
    } else if let Some(body) = segment.strip_suffix('\n') {
        (body, "\n")
    } else {
        (segment, "")
    }
}

fn key_of_line(line_without_eol: &str) -> Option<&str> {
    let trimmed = line_without_eol
        .trim_start_matches('\u{feff}')
        .trim();
    if trimmed.is_empty()
        || trimmed.starts_with('#')
        || trimmed.starts_with(';')
        || trimmed.starts_with("//")
    {
        return None;
    }
    let (key, _) = trimmed.split_once('=')?;
    Some(key.trim())
}

fn value_of_line(line_without_eol: &str) -> Option<&str> {
    let trimmed = line_without_eol
        .trim_start_matches('\u{feff}')
        .trim();
    if trimmed.is_empty()
        || trimmed.starts_with('#')
        || trimmed.starts_with(';')
        || trimmed.starts_with("//")
    {
        return None;
    }
    let (_, value) = trimmed.split_once('=')?;
    Some(value.trim())
}

/// Effective values: last occurrence wins. Keys are canonical (`SETTINGS` key).
fn read_managed_values(text: &str) -> BTreeMap<&'static str, String> {
    let mut found = BTreeMap::new();
    for line in text.lines() {
        if let Some(key) = key_of_line(line) {
            if let Some(def) = def_by_key(key) {
                if let Some(value) = value_of_line(line) {
                    found.insert(def.key, value.to_string());
                }
            }
        }
    }
    found
}

fn values_equal(def: &SettingDef, old: Option<&str>, new: Option<&str>) -> bool {
    match (old, new) {
        (None, None) => true,
        (Some(a), Some(b)) => {
            if def.kind == "number" {
                match (a.parse::<f64>(), b.parse::<f64>()) {
                    (Ok(av), Ok(bv)) => (av - bv).abs() <= 1e-9,
                    _ => a.trim() == b.trim(),
                }
            } else {
                a.trim() == b.trim()
            }
        }
        _ => false,
    }
}

fn count_unmanaged_lines(text: &str) -> u32 {
    let mut count = 0u32;
    for line in text.lines() {
        if let Some(key) = key_of_line(line) {
            if def_by_key(key).is_none() {
                count += 1;
            }
        }
    }
    count
}

struct AppliedCfg {
    text: String,
    changes: Vec<SettingChange>,
    warnings: Vec<String>,
}

fn compute_cfg_update(
    text: &str,
    updates: &BTreeMap<String, Option<String>>,
) -> Result<AppliedCfg, String> {
    let normalized = normalize_updates(updates)?;
    let existing = read_managed_values(text);

    let mut changes: Vec<SettingChange> = Vec::new();
    for def in SETTINGS.iter() {
        let Some(new_opt) = normalized.get(def.key) else {
            continue;
        };
        let old = existing.get(def.key).map(|v| v.clone());
        let new_value = new_opt.clone();
        if values_equal(def, old.as_deref(), new_value.as_deref()) {
            continue;
        }
        let old_line = text
            .lines()
            .find(|line| key_of_line(line).map(|key| key.eq_ignore_ascii_case(def.key)).unwrap_or(false))
            .map(|line| line.trim_end_matches('\r').to_string());
        let new_line = new_value
            .as_ref()
            .map(|value| format!("{} = {value}", def.key));
        changes.push(SettingChange {
            key: def.key.to_string(),
            label: def.label.to_string(),
            old_value: old,
            new_value,
            old_line,
            new_line,
        });
    }

    let had_bom = text.starts_with('\u{feff}');
    let body = text.strip_prefix('\u{feff}').unwrap_or(text);
    let default_eol = if body.contains("\r\n") { "\r\n" } else { "\n" };

    let mut out = String::with_capacity(body.len() + 64);
    let mut seen: BTreeSet<&'static str> = BTreeSet::new();
    for segment in body.split_inclusive('\n') {
        let (content, eol) = strip_eol(segment);
        let canonical_key = key_of_line(content).and_then(|key| def_by_key(key).map(|def| def.key));
        if let Some(def_key) = canonical_key {
            if let Some(new_opt) = normalized.get(def_key) {
                if seen.contains(def_key) {
                    // Drop duplicate definitions of a managed key.
                    continue;
                }
                seen.insert(def_key);
                match new_opt {
                    None => continue,
                    Some(value) => {
                        out.push_str(&format!("{def_key} = {value}"));
                        out.push_str(eol);
                        continue;
                    }
                }
            }
        }
        out.push_str(content);
        out.push_str(eol);
    }
    for def in SETTINGS.iter() {
        if let Some(Some(value)) = normalized.get(def.key) {
            if !seen.contains(def.key) {
                if !out.is_empty() && !out.ends_with('\n') {
                    out.push_str(default_eol);
                }
                out.push_str(&format!("{} = {value}", def.key));
                out.push_str(default_eol);
                seen.insert(def.key);
            }
        }
    }

    let mut final_text = String::with_capacity(out.len() + 3);
    if had_bom {
        final_text.push('\u{feff}');
    }
    final_text.push_str(&out);

    let mut warnings: Vec<String> = Vec::new();
    let effective = read_managed_values(&final_text);
    let value_of = |key: &str| effective.get(key).map(|v| v.as_str());
    if value_of("r_Fullscreen") == Some("1") && value_of("r_FullscreenWindow") == Some("1") {
        warnings.push(
            "独占全屏（r_Fullscreen = 1）与无边框窗口（r_FullscreenWindow = 1）同时开启，可能导致显示模式异常；建议只保留其中一项。"
                .to_string(),
        );
    }
    if let (Some(width), Some(height)) = (value_of("r_Width"), value_of("r_Height")) {
        let width_ok = width.parse::<f64>().map(|v| (1024.0..=7680.0).contains(&v)).unwrap_or(false);
        let height_ok = height.parse::<f64>().map(|v| (576.0..=4320.0).contains(&v)).unwrap_or(false);
        if !width_ok || !height_ok {
            warnings.push("分辨率数值超出了允许范围，请检查 r_Width / r_Height。".to_string());
        }
    }

    Ok(AppliedCfg {
        text: final_text,
        changes,
        warnings,
    })
}

fn make_preview(text: &str, applied: &AppliedCfg, file_existed: bool) -> SettingsPreview {
    let summary = if applied.changes.is_empty() {
        "没有需要写入的更改。".to_string()
    } else {
        format!(
            "将修改 {} 项设置，其余 {} 行非托管内容（含注释与其他设置）保持不变。",
            applied.changes.len(),
            count_unmanaged_lines(text)
        )
    };
    SettingsPreview {
        changes: applied.changes.clone(),
        warnings: applied.warnings.clone(),
        file_existed,
        summary,
        unmanaged_line_count: count_unmanaged_lines(text),
    }
}

// ---------------------------------------------------------------------------
// Filesystem helpers & backups
// ---------------------------------------------------------------------------

struct SettingsPaths {
    backups_root: PathBuf,
}

fn settings_paths(app: &AppHandle) -> Result<SettingsPaths, String> {
    let root = app
        .path()
        .app_data_dir()
        .map_err(|error| format!("无法定位应用数据目录：{error}"))?
        .join("game-tools")
        .join("settings")
        .join("backups");
    fs::create_dir_all(&root).map_err(|error| format!("无法创建设置备份目录：{error}"))?;
    Ok(SettingsPaths {
        backups_root: root,
    })
}

fn root_key(root: &Path) -> String {
    let normalized = strip_verbatim(root).replace('/', "\\").to_lowercase();
    sha256_bytes(normalized.as_bytes())[..16].to_string()
}

fn read_backup_manifests(paths: &SettingsPaths, key: &str) -> Vec<(SettingsBackupManifest, PathBuf)> {
    let base = paths.backups_root.join(key);
    let mut list = Vec::new();
    if let Ok(entries) = fs::read_dir(&base) {
        for entry in entries.flatten() {
            let dir = entry.path();
            if !dir.is_dir() {
                continue;
            }
            if let Ok(bytes) = fs::read(dir.join("manifest.json")) {
                if let Ok(manifest) = serde_json::from_slice::<SettingsBackupManifest>(&bytes) {
                    list.push((manifest, dir));
                }
            }
        }
    }
    list.sort_by(|a, b| {
        b.0.created_at_ms
            .cmp(&a.0.created_at_ms)
            .then_with(|| b.0.id.cmp(&a.0.id))
    });
    list
}

fn backup_info(manifest: &SettingsBackupManifest) -> SettingsBackupInfo {
    SettingsBackupInfo {
        id: manifest.id.clone(),
        created_at_ms: manifest.created_at_ms,
        reason: manifest.reason.clone(),
        label: manifest.label.clone(),
        file_existed: manifest.file_existed,
        size: manifest.size,
        sha256: manifest.sha256.clone(),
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

fn create_settings_backup(
    paths: &SettingsPaths,
    root: &Path,
    key: &str,
    reason: &str,
) -> Result<SettingsBackupManifest, String> {
    let base = paths.backups_root.join(key);
    fs::create_dir_all(&base).map_err(|error| format!("无法创建设置备份目录：{error}"))?;
    let mut id = format_stamp(now_ms());
    let mut attempt = 0u32;
    while base.join(&id).exists() {
        attempt += 1;
        if attempt > 30 {
            return Err("无法生成唯一的设置备份标识".to_string());
        }
        id = format!("{}-{attempt}", format_stamp(now_ms()));
    }
    let dir = base.join(&id);
    fs::create_dir_all(&dir).map_err(|error| format!("无法创建设置备份目录：{error}"))?;
    let cfg = root.join("user.cfg");
    let existed = cfg.is_file();
    let mut size = 0u64;
    let mut sha = None;
    if existed {
        fs::copy(&cfg, dir.join("user.cfg.bak"))
            .map_err(|error| format!("备份 user.cfg 失败：{error}"))?;
        size = fs::metadata(&cfg).map(|meta| meta.len()).unwrap_or(0);
        sha = sha256_file(&cfg).ok();
    }
    let label = match reason {
        "apply" => "修改游戏设置前",
        "before-restore" => "恢复设置前",
        _ => "设置备份",
    };
    let manifest = SettingsBackupManifest {
        id,
        created_at_ms: now_ms(),
        reason: reason.to_string(),
        label: label.to_string(),
        file_existed: existed,
        size,
        sha256: sha,
    };
    let bytes = serde_json::to_vec_pretty(&manifest)
        .map_err(|error| format!("无法序列化设置备份清单：{error}"))?;
    write_atomic(&dir.join("manifest.json"), &bytes)?;
    prune_backups(&base, &manifest.id);
    Ok(manifest)
}

fn rollback_settings(cfg: &Path, backup_dir: &Path, manifest: &SettingsBackupManifest) -> Vec<String> {
    let mut errors = Vec::new();
    if manifest.file_existed {
        match fs::read(backup_dir.join("user.cfg.bak")) {
            Ok(bytes) => {
                if let Err(error) = write_atomic(cfg, &bytes) {
                    errors.push(error);
                }
            }
            Err(error) => errors.push(format!("无法读取设置备份：{error}")),
        }
    } else if cfg.exists() {
        if let Err(error) = fs::remove_file(cfg) {
            errors.push(format!("无法移除新建的 user.cfg：{error}"));
        }
    }
    errors
}

fn with_rollback(message: String, rollback: Vec<String>) -> String {
    if rollback.is_empty() {
        format!("{message}（已回滚到修改前状态）")
    } else {
        format!("{message}（回滚时遇到问题：{}）", rollback.join("；"))
    }
}

// ---------------------------------------------------------------------------
// State & commands
// ---------------------------------------------------------------------------

fn read_cfg_text(root: &Path) -> Result<(String, bool), String> {
    let cfg = root.join("user.cfg");
    if !cfg.is_file() {
        return Ok((String::new(), false));
    }
    let bytes = fs::read(&cfg).map_err(|error| format!("读取 user.cfg 失败：{error}"))?;
    let text = String::from_utf8(bytes)
        .map_err(|_| "user.cfg 不是 UTF-8 文本，无法安全分析；请先手动检查该文件。".to_string())?;
    Ok((text, true))
}

fn build_state(app: &AppHandle, root_input: &str) -> Result<GameSettingsState, String> {
    let root = resolve_game_root(root_input)?;
    let paths = settings_paths(app)?;
    let key = root_key(&root);
    let (game_running, running_warning) = check_game_running();
    let cfg = root.join("user.cfg");
    let (text, exists) = read_cfg_text(&root)?;
    let meta = fs::metadata(&cfg).ok();
    let existing = read_managed_values(&text);
    let settings = SETTINGS
        .iter()
        .map(|def| SettingItem {
            key: def.key.to_string(),
            label: def.label.to_string(),
            description: def.description.to_string(),
            group: def.group.to_string(),
            kind: def.kind.to_string(),
            options: def
                .options
                .iter()
                .map(|(value, label)| SettingOptionView {
                    value: value.to_string(),
                    label: label.to_string(),
                })
                .collect(),
            min: def.min,
            max: def.max,
            step: def.step,
            unit: def.unit.map(|v| v.to_string()),
            hint: def.hint.map(|v| v.to_string()),
            value: existing.get(def.key).cloned(),
        })
        .collect();
    let backups = read_backup_manifests(&paths, &key)
        .iter()
        .map(|(manifest, _)| backup_info(manifest))
        .collect();
    Ok(GameSettingsState {
        root: strip_verbatim(&root),
        mode: root
            .file_name()
            .map(|name| name.to_string_lossy().to_string())
            .unwrap_or_else(|| "UNKNOWN".to_string()),
        game_running,
        running_warning,
        user_cfg_path: strip_verbatim(&cfg),
        user_cfg_exists: exists,
        file_size: meta.as_ref().map(|m| m.len()).unwrap_or(0),
        modified_ms: meta.as_ref().and_then(file_mtime_ms),
        settings,
        backups,
        backup_dir: strip_verbatim(&paths.backups_root.join(&key)),
        unmanaged_line_count: count_unmanaged_lines(&text),
        notes: vec![
            "仅可修改本页列出的白名单设置项；其余行（含注释、g_language、g_languageAudio 与其他自定义项）会原样保留。".to_string(),
            "写入前会展示 diff 预览并自动备份 user.cfg；恢复备份也会先保存当前状态。".to_string(),
            "请先完全关闭游戏再应用设置；部分设置需要重启游戏或重新进入显示设置后生效。".to_string(),
            "游戏内设置界面可能会覆盖 user.cfg 中的同名项；本页只修改 user.cfg，不修改游戏内存、不绕过反作弊。".to_string(),
        ],
    })
}

#[tauri::command]
pub async fn get_game_settings(app: AppHandle, root: String) -> Result<GameSettingsState, String> {
    tauri::async_runtime::spawn_blocking(move || get_game_settings_inner(app, root))
        .await
        .map_err(|error| format!("读取游戏设置的后台任务失败：{error}"))?
}

fn get_game_settings_inner(app: AppHandle, root: String) -> Result<GameSettingsState, String> {
    build_state(&app, &root)
}

#[tauri::command]
pub async fn preview_game_settings(
    root: String,
    updates: BTreeMap<String, Option<String>>,
) -> Result<SettingsPreview, String> {
    tauri::async_runtime::spawn_blocking(move || preview_game_settings_inner(root, updates))
        .await
        .map_err(|error| format!("预览游戏设置的后台任务失败：{error}"))?
}

fn preview_game_settings_inner(
    root: String,
    updates: BTreeMap<String, Option<String>>,
) -> Result<SettingsPreview, String> {
    let root_path = resolve_game_root(&root)?;
    let (text, exists) = read_cfg_text(&root_path)?;
    let applied = compute_cfg_update(&text, &updates)?;
    Ok(make_preview(&text, &applied, exists))
}

static SETTINGS_BUSY: AtomicBool = AtomicBool::new(false);

struct SettingsBusyGuard;

impl SettingsBusyGuard {
    fn acquire() -> Result<Self, String> {
        if SETTINGS_BUSY
            .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
            .is_err()
        {
            return Err("已有游戏设置写入任务正在执行，请稍候。".to_string());
        }
        Ok(SettingsBusyGuard)
    }
}

impl Drop for SettingsBusyGuard {
    fn drop(&mut self) {
        SETTINGS_BUSY.store(false, Ordering::SeqCst);
    }
}

#[tauri::command]
pub async fn apply_game_settings(
    app: AppHandle,
    root: String,
    updates: BTreeMap<String, Option<String>>,
) -> Result<SettingsActionResult, String> {
    tauri::async_runtime::spawn_blocking(move || apply_game_settings_inner(app, root, updates))
        .await
        .map_err(|error| format!("应用游戏设置的后台任务失败：{error}"))?
}

fn apply_game_settings_inner(
    app: AppHandle,
    root: String,
    updates: BTreeMap<String, Option<String>>,
) -> Result<SettingsActionResult, String> {
    let started = Instant::now();
    let _guard = SettingsBusyGuard::acquire()?;
    let root_path = resolve_game_root(&root)?;
    let paths = settings_paths(&app)?;
    let key = root_key(&root_path);

    let (running, _) = check_game_running();
    if running {
        return Err("检测到 Star Citizen 正在运行。请先完全关闭游戏后再修改设置。".to_string());
    }

    let (text, existed) = read_cfg_text(&root_path)?;
    let applied = compute_cfg_update(&text, &updates)?;
    if applied.changes.is_empty() {
        return Err("没有需要写入的更改。".to_string());
    }
    let cfg = root_path.join("user.cfg");
    let backup = create_settings_backup(&paths, &root_path, &key, "apply")?;
    let backup_dir = paths.backups_root.join(&key).join(&backup.id);

    if let Err(error) = write_atomic(&cfg, applied.text.as_bytes()) {
        let rollback = rollback_settings(&cfg, &backup_dir, &backup);
        return Err(with_rollback(format!("写入 user.cfg 失败：{error}"), rollback));
    }

    let state = build_state(&app, &strip_verbatim(&root_path))?;
    Ok(SettingsActionResult {
        state,
        backup_id: backup.id.clone(),
        message: format!(
            "已应用 {} 项设置{}，其余内容保持不变。",
            applied.changes.len(),
            if existed { "" } else { "（新建 user.cfg）" }
        ),
        changes: applied.changes,
        restored_from: None,
        elapsed_ms: started.elapsed().as_millis() as u64,
    })
}

#[tauri::command]
pub async fn restore_game_settings_backup(
    app: AppHandle,
    root: String,
    backup_id: Option<String>,
) -> Result<SettingsActionResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        restore_game_settings_backup_inner(app, root, backup_id)
    })
    .await
    .map_err(|error| format!("恢复游戏设置的后台任务失败：{error}"))?
}

fn restore_game_settings_backup_inner(
    app: AppHandle,
    root: String,
    backup_id: Option<String>,
) -> Result<SettingsActionResult, String> {
    let started = Instant::now();
    let _guard = SettingsBusyGuard::acquire()?;
    let root_path = resolve_game_root(&root)?;
    let paths = settings_paths(&app)?;
    let key = root_key(&root_path);

    let (running, _) = check_game_running();
    if running {
        return Err("检测到 Star Citizen 正在运行。请先完全关闭游戏后再恢复设置备份。".to_string());
    }

    let manifests = read_backup_manifests(&paths, &key);
    if manifests.is_empty() {
        return Err("还没有可恢复的设置备份。修改设置时会自动创建备份。".to_string());
    }
    let (chosen, chosen_dir) = match &backup_id {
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
                .find(|(manifest, _)| manifest.id == *id)
                .cloned()
                .ok_or_else(|| format!("未找到设置备份：{id}"))?
        }
        None => manifests[0].clone(),
    };
    if !chosen_dir.is_dir() {
        return Err("设置备份文件已不存在，无法恢复".to_string());
    }

    let snapshot = create_settings_backup(&paths, &root_path, &key, "before-restore")?;
    let snapshot_dir = paths.backups_root.join(&key).join(&snapshot.id);
    let cfg = root_path.join("user.cfg");

    if chosen.file_existed {
        let bytes = fs::read(chosen_dir.join("user.cfg.bak"))
            .map_err(|error| format!("无法读取设置备份文件：{error}"))?;
        if let Err(error) = write_atomic(&cfg, &bytes) {
            let rollback = rollback_settings(&cfg, &snapshot_dir, &snapshot);
            return Err(with_rollback(format!("恢复设置失败：{error}"), rollback));
        }
    } else if cfg.exists() {
        if let Err(error) = fs::remove_file(&cfg) {
            let rollback = rollback_settings(&cfg, &snapshot_dir, &snapshot);
            return Err(with_rollback(format!("移除 user.cfg 失败：{error}"), rollback));
        }
    }

    let state = build_state(&app, &strip_verbatim(&root_path))?;
    Ok(SettingsActionResult {
        state,
        backup_id: snapshot.id.clone(),
        changes: Vec::new(),
        restored_from: Some(chosen.id.clone()),
        message: format!(
            "已恢复设置备份 {}（{}）。恢复前的状态已另存为备份。",
            chosen.id, chosen.label
        ),
        elapsed_ms: started.elapsed().as_millis() as u64,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn updates(pairs: &[(&str, Option<&str>)]) -> BTreeMap<String, Option<String>> {
        pairs
            .iter()
            .map(|(key, value)| (key.to_string(), value.map(|v| v.to_string())))
            .collect()
    }

    #[test]
    fn updates_whitelisted_keys_and_preserves_other_content() {
        let input = "\u{feff}# keep comment\r\ng_language = chinese_(simplified)\r\nr_VSync = 1\r\nr_MotionBlur = 1\r\nunknown_cvar = 42\r\n";
        let applied = compute_cfg_update(
            input,
            &updates(&[
                ("r_VSync", Some("0")),
                ("r_MotionBlur", Some("0")),
                ("r_DisplayInfo", Some("3")),
                ("sys_MaxFPS", Some("120")),
                ("r_Sharpening", Some("0.25")),
            ]),
        )
        .unwrap();
        assert_eq!(applied.changes.len(), 5);
        assert!(applied.text.starts_with('\u{feff}'));
        assert!(applied.text.contains("# keep comment\r\n"));
        assert!(applied.text.contains("g_language = chinese_(simplified)\r\n"));
        assert!(applied.text.contains("r_VSync = 0\r\n"));
        assert!(applied.text.contains("r_MotionBlur = 0\r\n"));
        assert!(applied.text.contains("r_DisplayInfo = 3\r\n"));
        assert!(applied.text.contains("sys_MaxFPS = 120\r\n"));
        assert!(applied.text.contains("r_Sharpening = 0.25\r\n"));
        assert!(applied.text.contains("unknown_cvar = 42\r\n"));
        // No-op when values already match.
        let noop = compute_cfg_update(&applied.text, &updates(&[("r_VSync", Some("0"))])).unwrap();
        assert!(noop.changes.is_empty());
    }

    #[test]
    fn removes_key_and_collapses_duplicates() {
        let input = "r_DisplayInfo = 1\nr_DisplayInfo = 2\nr_MotionBlur = 1\n";
        let applied = compute_cfg_update(
            input,
            &updates(&[
                ("r_DisplayInfo", Some("0")),
                ("r_MotionBlur", None),
                ("r_VSync", Some("1")),
            ]),
        )
        .unwrap();
        assert_eq!(applied.text.matches("r_DisplayInfo").count(), 1);
        assert!(applied.text.contains("r_DisplayInfo = 0\n"));
        assert!(!applied.text.contains("r_MotionBlur"));
        assert!(applied.text.contains("r_VSync = 1\n"));
        assert_eq!(applied.changes.len(), 3);
    }

    #[test]
    fn rejects_unknown_key_and_out_of_range_values() {
        assert!(compute_cfg_update("", &updates(&[("r_Evil", Some("1"))])).is_err());
        assert!(compute_cfg_update("", &updates(&[("r_VSync", Some("2"))])).is_err());
        assert!(compute_cfg_update("", &updates(&[("sys_MaxFPS", Some("900"))])).is_err());
        assert!(compute_cfg_update("", &updates(&[("sys_MaxFPS", Some("60.5"))])).is_err());
        assert!(compute_cfg_update("", &updates(&[("r_Sharpening", Some("0.33"))])).is_err());
        assert!(compute_cfg_update("", &updates(&[("r_Width", Some("800"))])).is_err());
        assert!(compute_cfg_update("", &updates(&[("r_Width", Some("2560"))])).is_ok());
    }

    #[test]
    fn warns_when_fullscreen_and_borderless_are_both_enabled() {
        let applied = compute_cfg_update(
            "",
            &updates(&[
                ("r_Fullscreen", Some("1")),
                ("r_FullscreenWindow", Some("1")),
            ]),
        )
        .unwrap();
        assert_eq!(applied.warnings.len(), 1);
        assert!(applied.warnings[0].contains("r_Fullscreen"));
    }

    #[test]
    fn handles_case_insensitive_existing_keys_and_missing_final_newline() {
        let input = "r_displayinfo = 1\nr_fullscreenwindow = 0";
        let applied = compute_cfg_update(
            input,
            &updates(&[
                ("r_DisplayInfo", Some("3")),
                ("r_FullscreenWindow", Some("1")),
                ("r_Width", Some("2560")),
            ]),
        )
        .unwrap();
        assert!(applied.text.contains("r_DisplayInfo = 3\n"));
        assert!(applied.text.contains("r_FullscreenWindow = 1\n"));
        assert!(applied.text.contains("r_Width = 2560\n"));
        assert!(!applied.text.contains("r_displayinfo"));
        assert!(!applied.text.contains("r_fullscreenwindow"));
    }
}
