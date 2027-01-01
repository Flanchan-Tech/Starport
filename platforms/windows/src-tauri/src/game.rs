//! Star Citizen installation detection and read-only `Game.log` analysis.
//!
//! `Game.log` does not contain continuous player coordinates. The report in
//! this module reconstructs what can be proven from the log: PU sessions,
//! jurisdiction notifications, vehicle channels / control tokens, internal
//! transit, vehicle spawns/stows, loadout changes and insurance claims. The UI
//! must state that limitation instead of inventing a coordinate trail.

use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::LazyLock;

use regex::Regex;
use serde::Serialize;

use crate::util::{
    check_game_running, file_mtime_ms, iso_to_ms, now_ms, read_cfg_value, sha256_bytes,
    strip_verbatim,
};

// ---------------------------------------------------------------------------
// Installation detection
// ---------------------------------------------------------------------------

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct GameModeInfo {
    pub root: String,
    pub mode: String,
    pub game_dir: String,
    pub drive: String,
    pub data_p4k: bool,
    pub data_p4k_size: u64,
    pub game_log_path: String,
    pub game_log_exists: bool,
    pub game_log_size: u64,
    pub game_log_modified_ms: Option<u64>,
    pub user_cfg_path: String,
    pub user_cfg_exists: bool,
    pub user_cfg_language: Option<String>,
    pub user_cfg_audio_language: Option<String>,
    pub localization_path: String,
    pub localization_exists: bool,
    pub localization_size: u64,
    pub localization_modified_ms: Option<u64>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DetectedInstallations {
    pub game_running: bool,
    pub running_warning: Option<String>,
    pub installations: Vec<GameModeInfo>,
    pub scanned_roots: Vec<String>,
}

fn mode_rank(mode: &str) -> u8 {
    match mode.to_ascii_uppercase().as_str() {
        "LIVE" => 0,
        "PTU" => 1,
        "EPTU" => 2,
        "HOTFIX" => 3,
        "TECH-PREVIEW" | "TECHPREVIEW" => 4,
        _ => 5,
    }
}

/// A directory is considered a game mode when it contains `Data.p4k`, or when
/// it looks like the writer+data layout (useful for test fixtures and partial
/// installs that do not ship a full p4k).
fn is_mode_dir(dir: &Path) -> bool {
    dir.join("Data.p4k").is_file() || (dir.join("Game.log").is_file() && dir.join("data").is_dir())
}

fn child_modes(dir: &Path) -> Vec<PathBuf> {
    let mut out = Vec::new();
    if let Ok(entries) = fs::read_dir(dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_dir() && is_mode_dir(&path) {
                out.push(path);
            }
        }
    }
    out.sort_by(|a, b| {
        let an = a.file_name().map(|v| v.to_string_lossy().to_uppercase()).unwrap_or_default();
        let bn = b.file_name().map(|v| v.to_string_lossy().to_uppercase()).unwrap_or_default();
        mode_rank(&an).cmp(&mode_rank(&bn)).then(a.cmp(b))
    });
    out
}

/// Resolve a user-supplied path into a game mode directory. Accepts the LIVE /
/// PTU folder itself, or a `StarCitizen` parent when it resolves unambiguously
/// (or when LIVE exists).
pub fn resolve_game_root(root: &str) -> Result<PathBuf, String> {
    let raw = root.trim().trim_matches('"').trim();
    if raw.is_empty() {
        return Err("请输入或选择游戏目录".to_string());
    }
    let path = PathBuf::from(raw);
    if !path.is_absolute() {
        return Err("请输入完整的绝对路径，例如 E:\\Roberts Space Industries\\StarCitizen\\LIVE".to_string());
    }
    let canon = path
        .canonicalize()
        .map_err(|_| format!("目录不存在或无法访问：{raw}"))?;
    if !canon.is_dir() {
        return Err(format!("所选路径不是目录：{raw}"));
    }
    if is_mode_dir(&canon) {
        return Ok(canon);
    }
    let modes = child_modes(&canon);
    if modes.len() == 1 {
        return Ok(modes[0].canonicalize().unwrap_or(modes[0].clone()));
    }
    if modes.iter().any(|m| {
        m.file_name()
            .map(|name| name.to_string_lossy().eq_ignore_ascii_case("LIVE"))
            .unwrap_or(false)
    }) {
        let live = modes
            .iter()
            .find(|m| {
                m.file_name()
                    .map(|name| name.to_string_lossy().eq_ignore_ascii_case("LIVE"))
                    .unwrap_or(false)
            })
            .cloned()
            .unwrap_or_else(|| modes[0].clone());
        return Ok(live.canonicalize().unwrap_or(live));
    }
    Err("这不是有效的《星际公民》游戏目录：缺少 Data.p4k，且目录下没有可识别的 LIVE / PTU 子目录。".to_string())
}

fn build_mode_info(dir: &Path) -> Result<GameModeInfo, String> {
    let canon = dir
        .canonicalize()
        .map_err(|error| format!("无法访问 {}：{error}", dir.display()))?;
    let root = strip_verbatim(&canon);
    let mode = canon
        .file_name()
        .map(|value| value.to_string_lossy().to_string())
        .unwrap_or_else(|| "UNKNOWN".to_string());
    let game_dir = canon.parent().map(strip_verbatim).unwrap_or_default();
    let drive = root.chars().take(2).collect::<String>();

    let p4k = canon.join("Data.p4k");
    let p4k_meta = fs::metadata(&p4k).ok();
    let log = canon.join("Game.log");
    let log_meta = fs::metadata(&log).ok();
    let cfg = canon.join("user.cfg");
    let cfg_meta = fs::metadata(&cfg).ok();
    let cfg_text = fs::read(&cfg)
        .map(|bytes| String::from_utf8_lossy(&bytes).to_string())
        .unwrap_or_default();
    let loc = canon
        .join("data")
        .join("Localization")
        .join("chinese_(simplified)")
        .join("global.ini");
    let loc_meta = fs::metadata(&loc).ok();

    Ok(GameModeInfo {
        root,
        mode,
        game_dir,
        drive,
        data_p4k: p4k_meta.is_some(),
        data_p4k_size: p4k_meta.as_ref().map(|m| m.len()).unwrap_or(0),
        game_log_path: strip_verbatim(&log),
        game_log_exists: log_meta.is_some(),
        game_log_size: log_meta.as_ref().map(|m| m.len()).unwrap_or(0),
        game_log_modified_ms: log_meta.as_ref().and_then(file_mtime_ms),
        user_cfg_path: strip_verbatim(&cfg),
        user_cfg_exists: cfg_meta.is_some(),
        user_cfg_language: read_cfg_value(&cfg_text, "g_language"),
        user_cfg_audio_language: read_cfg_value(&cfg_text, "g_languageAudio"),
        localization_path: strip_verbatim(&loc),
        localization_exists: loc_meta.is_some(),
        localization_size: loc_meta.as_ref().map(|m| m.len()).unwrap_or(0),
        localization_modified_ms: loc_meta.as_ref().and_then(file_mtime_ms),
    })
}

fn collect_base(
    base: &Path,
    found: &mut BTreeMap<String, GameModeInfo>,
    scanned: &mut Vec<String>,
) {
    if !base.is_dir() {
        return;
    }
    let key = strip_verbatim(base);
    if scanned.iter().any(|item| item.eq_ignore_ascii_case(&key)) {
        return;
    }
    scanned.push(key);
    if is_mode_dir(base) {
        if let Ok(info) = build_mode_info(base) {
            found.entry(info.root.clone()).or_insert(info);
        }
    }
    if let Ok(entries) = fs::read_dir(base) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_dir() && is_mode_dir(&path) {
                if let Ok(info) = build_mode_info(&path) {
                    found.entry(info.root.clone()).or_insert(info);
                }
            }
        }
    }
}

#[tauri::command]
pub async fn detect_game_installations() -> DetectedInstallations {
    match tauri::async_runtime::spawn_blocking(detect_game_installations_inner).await {
        Ok(result) => result,
        Err(error) => DetectedInstallations {
            game_running: false,
            running_warning: Some(format!("检测游戏目录的后台任务失败：{error}")),
            installations: Vec::new(),
            scanned_roots: Vec::new(),
        },
    }
}

fn detect_game_installations_inner() -> DetectedInstallations {
    let mut found: BTreeMap<String, GameModeInfo> = BTreeMap::new();
    let mut scanned: Vec<String> = Vec::new();
    for letter in b'A'..=b'Z' {
        let drive = format!("{}:\\", letter as char);
        if !Path::new(&drive).exists() {
            continue;
        }
        let bases = [
            format!("{drive}Roberts Space Industries\\StarCitizen"),
            format!("{drive}Program Files\\Roberts Space Industries\\StarCitizen"),
            format!("{drive}Program Files (x86)\\Roberts Space Industries\\StarCitizen"),
            format!("{drive}Games\\Roberts Space Industries\\StarCitizen"),
            format!("{drive}RSI\\StarCitizen"),
            format!("{drive}StarCitizen"),
        ];
        for base in bases {
            collect_base(Path::new(&base), &mut found, &mut scanned);
        }
    }
    let mut installations: Vec<GameModeInfo> = found.into_values().collect();
    installations.sort_by(|a, b| {
        mode_rank(&a.mode)
            .cmp(&mode_rank(&b.mode))
            .then_with(|| a.root.to_lowercase().cmp(&b.root.to_lowercase()))
    });
    let (game_running, running_warning) = check_game_running();
    DetectedInstallations {
        game_running,
        running_warning,
        installations,
        scanned_roots: scanned,
    }
}

/// Inspect one user supplied directory (read-only).
#[tauri::command]
pub async fn inspect_game_installation(root: String) -> Result<GameModeInfo, String> {
    tauri::async_runtime::spawn_blocking(move || inspect_game_installation_inner(&root))
        .await
        .map_err(|error| format!("检查游戏目录的后台任务失败：{error}"))?
}

fn inspect_game_installation_inner(root: &str) -> Result<GameModeInfo, String> {
    let dir = resolve_game_root(root)?;
    build_mode_info(&dir)
}

// ---------------------------------------------------------------------------
// Game.log parsing
// ---------------------------------------------------------------------------

static TS_RE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"^<(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?Z>\s?(.*)$").unwrap()
});
static BUILD_RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"Build\((\d+)\)").unwrap());
static GAMEVER_RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"FileVersion:\s*([0-9.]+)").unwrap());
static CPU_RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"Host CPU:\s*(.+?)\s*$").unwrap());
static PLAYER_RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"Player \[([^\]]+)\] is changing location").unwrap());
static NICK_RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r#"nickname="([^"]+)""#).unwrap());
static GEID_RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"playerGEID=(\d+)").unwrap());
static CLIENT_RE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"Client (\d+) \[Team_GameServices\]\[Social\]").unwrap());
static LOCAL_NODE_RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"Local client node \[(\d+)\]").unwrap());
static LOC_RE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"Landing \[(\d+)\] -> \[(\d+)\]\. Location \[(\d+)\] -> \[(\d+)\]").unwrap()
});
static GAMERULES_RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r#"gamerules="([^"]+)""#).unwrap());
static DISC_RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r#"reason="([^"]+)""#).unwrap());
static CH_ZH_RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"频道 '([^']+)'").unwrap());
static CH_EN_RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"channel '([^']+)'").unwrap());
static JURIS_ZH_ENTER_RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"进入(.+?)管辖区").unwrap());
static JURIS_EN_ENTER_RE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"Entered (.+?) Jurisdiction").unwrap());
static JURIS_ZH_LEAVE_RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"离开(.+?)管辖区").unwrap());
static JURIS_EN_LEAVE_RE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?:Left|Exited) (.+?) Jurisdiction").unwrap());
static CONTROL_RE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"releasing control token for '([^']+)' \[(\d+)\]").unwrap()
});
static TRANSPORT_MANAGER_RE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"on manager \((TransportManager_[^)]+)\)").unwrap());
static SPAWN_RE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"SetVehicleSpawningInformations - VehicleEntityId: \[(\d+)\]").unwrap());
static LANDING_RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(LandingArea_[A-Za-z0-9_]+)").unwrap());
static STOW_ENTITY_RE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"stow current vehicle \[(\d+)\]").unwrap());
static LOADOUT_RE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"The loadout save of entity (\d+) in inventory (\d+):Location:(\d+) has (\d+) attach entries and (\d+) detach entries").unwrap()
});
static LOADOUT_ITEM_RE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(Detach|Attach) EntityId\[(\d+)\], EntityClass\[([^\]]+)\], Parent\[(\d+)\], Port\[([^\]]+)\]").unwrap()
});
static CLAIM_RE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"Sending claim request \[([0-9a-fA-F-]+)\] to server for entitlement \[([^\]]+)\]\. Expedited: (\d)").unwrap()
});
static CLAIM_RESP_RE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"Received claim response \[([0-9a-fA-F-]+)\] from server, result: (\w+)").unwrap()
});
static TRANSPORT_AREA_RE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"TransportManager_([A-Za-z0-9]+)_").unwrap());
static AREA_RE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(?i)(Area18|Orison|Lorville|New ?Babbage|Grim ?HEX)").unwrap()
});

#[derive(Serialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct GameLogMeta {
    pub build: Option<String>,
    pub game_version: Option<String>,
    pub host_cpu: Option<String>,
    pub player_name: Option<String>,
    pub player_geid: Option<String>,
    pub started_at_ms: Option<u64>,
    pub last_timestamp_ms: Option<u64>,
}

#[derive(Serialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct GameLogStats {
    pub total_lines: u32,
    pub parsed_lines: u32,
    pub pu_sessions: u32,
    pub pu_duration_ms: u64,
    pub first_timestamp_ms: Option<u64>,
    pub last_timestamp_ms: Option<u64>,
    pub vehicle_count: u32,
    pub timeline_events: u32,
    pub area_changes: u32,
    pub channel_changes: u32,
    pub transport_rides: u32,
    pub vehicle_spawns: u32,
    pub loadout_changes: u32,
    pub claims: u32,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct PuSession {
    pub index: u32,
    pub label: String,
    pub started_at_ms: u64,
    pub ended_at_ms: u64,
    pub duration_ms: u64,
    pub ended: bool,
    pub end_reason: Option<String>,
    pub start_location_id: Option<String>,
    pub area: Option<String>,
    pub vehicles: Vec<String>,
    pub event_count: u32,
}

#[derive(Serialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct LoadoutChange {
    pub port: String,
    pub removed: Option<String>,
    pub added: Option<String>,
}

#[derive(Serialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct TimelineEvent {
    pub id: u32,
    pub at_ms: u64,
    pub timestamp: String,
    pub kind: String,
    pub title: String,
    pub detail: String,
    pub session: Option<u32>,
    pub vehicle: Option<String>,
    pub entity_id: Option<String>,
    pub zone: Option<String>,
    pub sub_kind: Option<String>,
    pub manager: Option<String>,
    pub changes: Vec<LoadoutChange>,
    pub request_id: Option<String>,
    pub status: Option<String>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct VehicleSummary {
    pub name: String,
    pub class_name: Option<String>,
    pub entity_ids: Vec<String>,
    pub channel_names: Vec<String>,
    pub board_count: u32,
    pub leave_count: u32,
    pub control_release_count: u32,
    pub spawn_count: u32,
    pub first_seen_ms: u64,
    pub last_seen_ms: u64,
    pub boarded_duration_ms: u64,
    pub in_channel: bool,
    pub session_indexes: Vec<u32>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GameLogReport {
    pub path: String,
    pub file_size: u64,
    pub modified_ms: Option<u64>,
    pub sha256: String,
    pub generated_at_ms: u64,
    pub meta: GameLogMeta,
    pub stats: GameLogStats,
    pub sessions: Vec<PuSession>,
    pub timeline: Vec<TimelineEvent>,
    pub vehicles: Vec<VehicleSummary>,
    pub notes: Vec<String>,
}

#[derive(Clone)]
struct ParsedLine {
    ts: i64,
    iso: String,
    rest: String,
}

struct SessionBuild {
    index: u32,
    started_at_ms: u64,
    ended_at_ms: Option<u64>,
    ended: bool,
    end_reason: Option<String>,
    start_location_id: Option<String>,
    area: Option<String>,
    vehicle_names: BTreeSet<String>,
    event_count: u32,
    line_start: usize,
    line_end: usize,
}

struct VehicleBuild {
    name: String,
    class_name: Option<String>,
    entity_ids: BTreeSet<String>,
    channel_names: BTreeSet<String>,
    board_count: u32,
    leave_count: u32,
    control_release_count: u32,
    spawn_count: u32,
    first_seen_ms: u64,
    last_seen_ms: u64,
    boarded_duration_ms: u64,
    open_since_ms: Option<u64>,
    in_channel: bool,
    session_indexes: BTreeSet<u32>,
}

struct LogParser {
    sessions: Vec<SessionBuild>,
    current: Option<u32>,
    timeline: Vec<TimelineEvent>,
    vehicles: BTreeMap<String, VehicleBuild>,
    id_to_vehicle: BTreeMap<String, String>,
    claim_index: BTreeMap<String, usize>,
    pending: Vec<TimelineEvent>,
    last_ts: i64,
    last_iso: String,
    last_location: Option<(i64, String)>,
    player_geid: Option<String>,
}

fn make_event(
    at_ms: u64,
    timestamp: &str,
    kind: &str,
    title: &str,
    detail: String,
    session: Option<u32>,
) -> TimelineEvent {
    TimelineEvent {
        id: 0,
        at_ms,
        timestamp: timestamp.to_string(),
        kind: kind.to_string(),
        title: title.to_string(),
        detail,
        session,
        ..Default::default()
    }
}

impl LogParser {
    fn new(player_geid: Option<String>) -> Self {
        LogParser {
            sessions: Vec::new(),
            current: None,
            timeline: Vec::new(),
            vehicles: BTreeMap::new(),
            id_to_vehicle: BTreeMap::new(),
            claim_index: BTreeMap::new(),
            pending: Vec::new(),
            last_ts: 0,
            last_iso: String::new(),
            last_location: None,
            player_geid,
        }
    }

    fn record(&mut self, mut event: TimelineEvent) {
        if event.session.is_none() {
            event.session = self.current;
        }
        self.timeline.push(event);
    }

    fn record_area(&mut self, event: TimelineEvent) {
        if self.current.is_some() {
            self.record(event);
        } else {
            self.pending.push(event);
        }
    }

    fn touch_vehicle(&mut self, name: &str, ts: i64, session: Option<u32>) -> &mut VehicleBuild {
        let key = name.to_lowercase();
        let at = ts.max(0) as u64;
        let entry = self.vehicles.entry(key).or_insert_with(|| VehicleBuild {
            name: name.to_string(),
            class_name: None,
            entity_ids: BTreeSet::new(),
            channel_names: BTreeSet::new(),
            board_count: 0,
            leave_count: 0,
            control_release_count: 0,
            spawn_count: 0,
            first_seen_ms: at,
            last_seen_ms: at,
            boarded_duration_ms: 0,
            open_since_ms: None,
            in_channel: false,
            session_indexes: BTreeSet::new(),
        });
        if at < entry.first_seen_ms {
            entry.first_seen_ms = at;
        }
        if at > entry.last_seen_ms {
            entry.last_seen_ms = at;
        }
        if let Some(session) = session {
            entry.session_indexes.insert(session);
        }
        entry
    }

    fn start_session(&mut self, parsed: &[Option<ParsedLine>], i: usize, ts: i64, iso: &str) {
        if self.current.is_some() {
            return;
        }
        let index = self.sessions.len() as u32;
        let start_location_id = self
            .last_location
            .as_ref()
            .filter(|(at, _)| ts - *at <= 2000 && ts >= *at)
            .map(|(_, id)| id.clone());
        self.sessions.push(SessionBuild {
            index,
            started_at_ms: ts.max(0) as u64,
            ended_at_ms: None,
            ended: false,
            end_reason: None,
            start_location_id: start_location_id.clone(),
            area: None,
            vehicle_names: BTreeSet::new(),
            event_count: 0,
            line_start: i,
            line_end: parsed.len(),
        });
        self.current = Some(index);
        // Region notifications can be logged a few milliseconds before
        // `OnClientSpawned`; attach them to this session.
        let pending: Vec<TimelineEvent> = self.pending.drain(..).collect();
        for mut event in pending {
            if event.at_ms as i64 + 5000 >= ts {
                event.session = Some(index);
                self.timeline.push(event);
            }
        }
        let detail = match &start_location_id {
            Some(id) => format!("角色生成 · 库存位置 ID {id}"),
            None => "角色在 PU 中生成".to_string(),
        };
        let event = make_event(
            ts.max(0) as u64,
            iso,
            "session-start",
            "进入 PU 宇宙",
            detail,
            Some(index),
        );
        self.timeline.push(event);
    }

    fn close_session(&mut self, ts: i64, iso: &str, line_index: usize, reason: String) {
        let Some(index) = self.current.take() else {
            return;
        };
        let at = ts.max(0) as u64;
        let event = make_event(
            at,
            iso,
            "session-end",
            "离开 PU 宇宙",
            reason.clone(),
            Some(index),
        );
        self.timeline.push(event);
        if let Some(session) = self.sessions.get_mut(index as usize) {
            session.ended = true;
            session.ended_at_ms = Some(at);
            session.end_reason = Some(reason);
            session.line_end = line_index.max(session.line_start);
        }
    }

    fn finalize(
        mut self,
        parsed: &[Option<ParsedLine>],
        line_count: usize,
        content_ts: i64,
        content_iso: &str,
    ) -> (Vec<PuSession>, Vec<TimelineEvent>, Vec<VehicleSummary>, GameLogStats) {
        if let Some(index) = self.current.take() {
            let at = content_ts.max(0) as u64;
            self.timeline.push(make_event(
                at,
                content_iso,
                "session-end",
                "会话仍在进行",
                "日志到此结束，游戏可能仍在运行".to_string(),
                Some(index),
            ));
            if let Some(session) = self.sessions.get_mut(index as usize) {
                session.ended = false;
                session.ended_at_ms = Some(at);
                session.end_reason = None;
                session.line_end = line_count;
            }
        }

        // Area inference: transport managers are the strongest signal; city
        // names appearing loose in the log are a weak fallback.
        for session in &mut self.sessions {
            let end = session.line_end.min(parsed.len());
            let start = session.line_start.min(end);
            let mut scores: BTreeMap<String, u32> = BTreeMap::new();
            for pl in parsed[start..end].iter().flatten() {
                for cap in TRANSPORT_AREA_RE.captures_iter(&pl.rest) {
                    if let Some(name) = canonical_city(&cap[1]) {
                        *scores.entry(name).or_insert(0) += 10;
                    }
                }
                for cap in AREA_RE.captures_iter(&pl.rest) {
                    let Some(found) = cap.get(0) else { continue };
                    let before_ok = found.start() == 0
                        || !pl.rest.as_bytes()[found.start() - 1].is_ascii_alphanumeric();
                    let after_ok = found.end() == pl.rest.len()
                        || !pl.rest.as_bytes()[found.end()].is_ascii_alphanumeric();
                    if !before_ok || !after_ok {
                        continue;
                    }
                    if let Some(name) = canonical_city(&cap[1]) {
                        *scores.entry(name).or_insert(0) += 1;
                    }
                }
            }
            let best = scores.into_iter().max_by(|a, b| a.1.cmp(&b.1).then_with(|| b.0.cmp(&a.0)));
            session.area = best.and_then(|(name, score)| if score >= 10 { Some(name) } else { None });
        }

        // Link timeline events to vehicles discovered from control tokens.
        for event in &mut self.timeline {
            if event.vehicle.is_none() {
                if let Some(entity) = &event.entity_id {
                    if let Some(name) = self.id_to_vehicle.get(entity) {
                        event.vehicle = Some(name.clone());
                    }
                }
            }
        }
        for event in &self.timeline {
            if let Some(session) = event.session {
                if let Some(name) = &event.vehicle {
                    if let Some(build) = self.vehicles.get_mut(&name.to_lowercase()) {
                        build.session_indexes.insert(session);
                    }
                    if let Some(session_build) = self.sessions.get_mut(session as usize) {
                        session_build.vehicle_names.insert(name.clone());
                        session_build.event_count += 1;
                    }
                } else if let Some(session_build) = self.sessions.get_mut(session as usize) {
                    session_build.event_count += 1;
                }
            }
        }
        for event in &self.timeline {
            if event.kind == "vehicle-spawn" {
                if let Some(name) = &event.vehicle {
                    if let Some(build) = self.vehicles.get_mut(&name.to_lowercase()) {
                        build.spawn_count += 1;
                    }
                }
            }
        }

        // Close any channel still open when the log ends.
        for build in self.vehicles.values_mut() {
            if let Some(start) = build.open_since_ms.take() {
                let end = content_ts.max(0) as u64;
                if end > start {
                    build.boarded_duration_ms += end - start;
                }
            }
        }

        self.timeline.sort_by_key(|event| event.at_ms);
        for (i, event) in self.timeline.iter_mut().enumerate() {
            event.id = i as u32 + 1;
        }

        let mut vehicles: Vec<VehicleSummary> = self
            .vehicles
            .values()
            .map(|build| VehicleSummary {
                name: build.name.clone(),
                class_name: build.class_name.clone(),
                entity_ids: build.entity_ids.iter().cloned().collect(),
                channel_names: build.channel_names.iter().cloned().collect(),
                board_count: build.board_count,
                leave_count: build.leave_count,
                control_release_count: build.control_release_count,
                spawn_count: build.spawn_count,
                first_seen_ms: build.first_seen_ms,
                last_seen_ms: build.last_seen_ms,
                boarded_duration_ms: build.boarded_duration_ms,
                in_channel: build.in_channel,
                session_indexes: build.session_indexes.iter().copied().collect(),
            })
            .collect();
        vehicles.sort_by(|a, b| a.first_seen_ms.cmp(&b.first_seen_ms).then_with(|| a.name.cmp(&b.name)));

        let sessions: Vec<PuSession> = self
            .sessions
            .iter()
            .map(|build| {
                let ended_at = build.ended_at_ms.unwrap_or(build.started_at_ms);
                PuSession {
                    index: build.index,
                    label: format!("PU 会话 {}", build.index + 1),
                    started_at_ms: build.started_at_ms,
                    ended_at_ms: ended_at,
                    duration_ms: ended_at.saturating_sub(build.started_at_ms),
                    ended: build.ended,
                    end_reason: build.end_reason.clone(),
                    start_location_id: build.start_location_id.clone(),
                    area: build.area.clone(),
                    vehicles: build.vehicle_names.iter().cloned().collect(),
                    event_count: build.event_count,
                }
            })
            .collect();

        let count_kind = |kind: &str| self.timeline.iter().filter(|e| e.kind == kind).count() as u32;
        let stats = GameLogStats {
            total_lines: line_count as u32,
            parsed_lines: parsed.iter().filter(|line| line.is_some()).count() as u32,
            pu_sessions: sessions.len() as u32,
            pu_duration_ms: sessions.iter().map(|s| s.duration_ms).sum(),
            first_timestamp_ms: parsed.iter().flatten().map(|pl| pl.ts.max(0) as u64).min(),
            last_timestamp_ms: parsed.iter().flatten().map(|pl| pl.ts.max(0) as u64).max(),
            vehicle_count: vehicles.len() as u32,
            timeline_events: self.timeline.len() as u32,
            area_changes: count_kind("area-enter") + count_kind("area-exit"),
            channel_changes: count_kind("vehicle-board") + count_kind("vehicle-leave"),
            transport_rides: count_kind("transport"),
            vehicle_spawns: count_kind("vehicle-spawn"),
            loadout_changes: count_kind("loadout"),
            claims: count_kind("claim"),
        };

        (sessions, self.timeline, vehicles, stats)
    }
}

fn parse_lines(text: &str) -> Vec<Option<ParsedLine>> {
    let mut out = Vec::with_capacity(text.lines().count());
    for line in text.lines() {
        let line = line.trim_end_matches('\r');
        let Some(cap) = TS_RE.captures(line) else {
            out.push(None);
            continue;
        };
        let num = |index: usize| -> i64 { cap.get(index).map(|m| m.as_str()).unwrap_or("0").parse::<i64>().unwrap_or(0) };
        let millis = cap
            .get(7)
            .map(|m| {
                let raw = m.as_str();
                let padded = format!("{raw:0<3}");
                padded.chars().take(3).collect::<String>().parse::<u32>().unwrap_or(0)
            })
            .unwrap_or(0);
        let (year, month, day, hour, minute, second) = (
            num(1), num(2) as u32, num(3) as u32, num(4) as u32, num(5) as u32, num(6) as u32,
        );
        let Some(ts) = iso_to_ms(year, month, day, hour, minute, second, millis) else {
            out.push(None);
            continue;
        };
        let iso = format!("{year:04}-{month:02}-{day:02}T{hour:02}:{minute:02}:{second:02}.{millis:03}Z");
        out.push(Some(ParsedLine {
            ts,
            iso,
            rest: cap.get(8).map(|m| m.as_str()).unwrap_or("").to_string(),
        }));
    }
    out
}

fn extract_identity(parsed: &[Option<ParsedLine>]) -> (Option<String>, Option<String>) {
    let mut name: Option<String> = None;
    let mut geid: Option<String> = None;
    for pl in parsed.iter().flatten() {
        if name.is_none() {
            if let Some(cap) = PLAYER_RE.captures(&pl.rest) {
                name = Some(cap[1].to_string());
            }
        }
        if geid.is_none() {
            if let Some(cap) = GEID_RE.captures(&pl.rest) {
                geid = Some(cap[1].to_string());
            }
        }
    }
    if name.is_none() {
        for pl in parsed.iter().flatten() {
            if let Some(cap) = NICK_RE.captures(&pl.rest) {
                name = Some(cap[1].to_string());
                break;
            }
        }
    }
    if geid.is_none() {
        for pl in parsed.iter().flatten() {
            if let Some(cap) = CLIENT_RE.captures(&pl.rest) {
                geid = Some(cap[1].to_string());
                break;
            }
        }
    }
    (name, geid)
}

/// Only recognize actual landing zones. Transport managers also include
/// non-city names such as `Elevator_Left` / `CargoRear`; those must never be
/// mistaken for the session's area.
fn canonical_city(raw: &str) -> Option<String> {
    let normalized = raw.to_ascii_lowercase().replace(' ', "");
    match normalized.as_str() {
        "area18" => Some("Area18".to_string()),
        "orison" => Some("Orison".to_string()),
        "lorville" => Some("Lorville".to_string()),
        "newbabbage" => Some("New Babbage".to_string()),
        "grimhex" => Some("GrimHEX".to_string()),
        _ => None,
    }
}

fn jurisdiction_display(raw: &str) -> String {
    match raw.trim() {
        "弧光星" | "ArcCorp" => "弧光星（ArcCorp）".to_string(),
        "微科星" | "microTech" | "MicroTech" => "微科星（microTech）".to_string(),
        "赫斯顿" | "Hurston" | "Hurston Dynamics" => "赫斯顿（Hurston）".to_string(),
        "十字军" | "Crusader" | "Crusader Industries" => "十字军（Crusader）".to_string(),
        "地球" | "UEE" | "United Empire of Earth" => "地球联合帝国（UEE）".to_string(),
        other => other.to_string(),
    }
}

fn transport_label(manager: &str) -> String {
    let parts: Vec<&str> = manager.split('_').collect();
    if parts.len() >= 2 {
        match parts[1] {
            "Train" => format!(
                "{} · 轻轨列车 {}",
                parts[0],
                parts.get(2).copied().unwrap_or("")
            ),
            "Spaceport" => {
                if manager.contains("Hangars") {
                    format!("{} · 太空港机库电梯", parts[0])
                } else {
                    format!("{} · 太空港内部交通", parts[0])
                }
            }
            _ => format!("{} · {}", parts[0], parts[1..].join(" ")),
        }
    } else {
        manager.replace('_', " ")
    }
}

fn friendly_landing_area(area: &str) -> String {
    let mut parts: Vec<String> = Vec::new();
    for raw in area.trim_matches('_').split('_').filter(|p| !p.is_empty()) {
        let text = match raw {
            "ShipElevator" => "机库升降机".to_string(),
            "HangarSmallFront" => "小型机库前部".to_string(),
            "HangarXLTop" => "大型机库顶部".to_string(),
            "HangarMediumFront" => "中型机库前部".to_string(),
            "Pad" => continue,
            "MedA" => "中型停机位 A".to_string(),
            "MedB" => "中型停机位 B".to_string(),
            "SmallA" => "小型停机位 A".to_string(),
            "SmallB" => "小型停机位 B".to_string(),
            other => other.to_string(),
        };
        parts.push(text);
    }
    if parts.is_empty() {
        area.to_string()
    } else {
        parts.join(" · ")
    }
}

fn class_to_vehicle_name(class_name: &str) -> String {
    match class_name {
        "ANVL_Auxilia" => "HM6 Auxilia".to_string(),
        "ANVL_Liberator" => "Liberator".to_string(),
        "ANVL_Centurion" => "HM6 Centurion".to_string(),
        "GRIN_MTC" => "MTC".to_string(),
        "GRIN_MDC" => "MDC".to_string(),
        "AEGS_Avenger_Titan" => "Avenger Titan".to_string(),
        other => {
            let mut chars = other.chars();
            let prefix: String = chars.by_ref().take(4).collect();
            let rest: String = chars.collect();
            let is_code = prefix.len() == 4
                && prefix.chars().all(|c| c.is_ascii_uppercase())
                && rest.starts_with('_');
            let tail = if is_code { rest.trim_start_matches('_') } else { other };
            let spaced = tail.replace('_', " ").trim().to_string();
            if spaced.is_empty() {
                other.to_string()
            } else {
                spaced
            }
        }
    }
}

fn canonical_vehicle_name(channel_prefix: &str) -> String {
    let prefix = channel_prefix.trim();
    let lower = prefix.to_lowercase();
    const KNOWN: [&str; 6] = [
        "HM6 Auxilia",
        "Liberator",
        "HM6 Centurion",
        "Avenger Titan",
        "MTC",
        "MDC",
    ];
    for name in KNOWN {
        if lower.contains(&name.to_lowercase()) {
            return name.to_string();
        }
    }
    if prefix.is_empty() {
        "未知载具".to_string()
    } else {
        prefix.to_string()
    }
}

fn split_channel(channel: &str) -> (String, Option<String>) {
    if let Some((left, right)) = channel.rsplit_once(" : ") {
        (left.trim().to_string(), Some(right.trim().to_string()))
    } else {
        (channel.trim().to_string(), None)
    }
}

fn translate_disconnect_reason(reason: &str) -> String {
    let lower = reason.to_lowercase();
    if lower.contains("player requested disconnect") {
        "玩家请求断开连接".to_string()
    } else if lower.contains("timeout") {
        "连接超时".to_string()
    } else if lower.contains("disconnect") || lower.contains("disconnection") {
        "与服务器断开连接".to_string()
    } else {
        reason.to_string()
    }
}

fn handle_notification(
    parser: &mut LogParser,
    rest: &str,
    ts: i64,
    iso: &str,
    _line_index: usize,
) {
    let at_ms = ts.max(0) as u64;
    let session = parser.current;

    let joined = rest.contains("你已加入") || rest.contains("You have joined");
    let left = rest.contains("你退出了") || rest.contains("You have left");
    if joined || left {
        let channel = CH_ZH_RE
            .captures(rest)
            .or_else(|| CH_EN_RE.captures(rest))
            .map(|cap| cap[1].trim().to_string());
        let Some(channel) = channel else {
            return;
        };
        let lower = channel.to_lowercase();
        if channel.is_empty() || lower.contains("global") || channel.contains("全局") || channel.contains("公共") {
            return;
        }
        let (prefix, _player) = split_channel(&channel);
        let name = canonical_vehicle_name(&prefix);
        if joined {
            {
                let build = parser.touch_vehicle(&name, ts, session);
                build.board_count += 1;
                build.in_channel = true;
                build.open_since_ms = Some(at_ms);
                build.channel_names.insert(channel.clone());
            }
            let mut event = make_event(
                at_ms,
                iso,
                "vehicle-board",
                "登舰",
                format!("加入载具频道「{name}」"),
                session,
            );
            event.vehicle = Some(name);
            parser.record(event);
        } else {
            {
                let build = parser.touch_vehicle(&name, ts, session);
                build.leave_count += 1;
                build.in_channel = false;
                if let Some(start) = build.open_since_ms.take() {
                    if at_ms > start {
                        build.boarded_duration_ms += at_ms - start;
                    }
                }
            }
            let mut event = make_event(
                at_ms,
                iso,
                "vehicle-leave",
                "离舰",
                format!("离开载具频道「{name}」"),
                session,
            );
            event.vehicle = Some(name);
            parser.record(event);
        }
        return;
    }

    if rest.contains("进入监管区域") || rest.contains("Entered Monitored Space") {
        let mut event = make_event(
            at_ms,
            iso,
            "area-enter",
            "进入监管区域",
            "进入受监控空域".to_string(),
            session,
        );
        event.sub_kind = Some("monitored".to_string());
        parser.record_area(event);
        return;
    }
    if rest.contains("离开监管区域") || rest.contains("Exited Monitored Space") {
        let mut event = make_event(
            at_ms,
            iso,
            "area-exit",
            "离开监管区域",
            "离开受监控空域".to_string(),
            session,
        );
        event.sub_kind = Some("monitored".to_string());
        parser.record_area(event);
        return;
    }
    let jurisdiction_enter = JURIS_ZH_ENTER_RE
        .captures(rest)
        .or_else(|| JURIS_EN_ENTER_RE.captures(rest))
        .map(|cap| cap[1].trim().to_string());
    if let Some(zone) = jurisdiction_enter {
        let mut event = make_event(
            at_ms,
            iso,
            "area-enter",
            &format!("进入辖区 · {}", jurisdiction_display(&zone)),
            "辖区变更通知（位置由此推断）".to_string(),
            session,
        );
        event.zone = Some(zone);
        event.sub_kind = Some("jurisdiction".to_string());
        parser.record_area(event);
        return;
    }
    let jurisdiction_leave = JURIS_ZH_LEAVE_RE
        .captures(rest)
        .or_else(|| JURIS_EN_LEAVE_RE.captures(rest))
        .map(|cap| cap[1].trim().to_string());
    if let Some(zone) = jurisdiction_leave {
        let mut event = make_event(
            at_ms,
            iso,
            "area-exit",
            &format!("离开辖区 · {}", jurisdiction_display(&zone)),
            "辖区变更通知（位置由此推断）".to_string(),
            session,
        );
        event.zone = Some(zone);
        event.sub_kind = Some("jurisdiction".to_string());
        parser.record_area(event);
    }
}

fn handle_loadout(
    parser: &mut LogParser,
    parsed: &[Option<ParsedLine>],
    i: usize,
    ts: i64,
    iso: &str,
    rest: &str,
) {
    let Some(cap) = LOADOUT_RE.captures(rest) else {
        return;
    };
    let parent = cap[1].to_string();
    let mut changes: Vec<LoadoutChange> = Vec::new();
    let mut j = i + 1;
    while j < parsed.len() {
        let Some(pl) = parsed[j].as_ref() else {
            break;
        };
        if pl.ts != ts {
            break;
        }
        let text = pl.rest.trim_start();
        if text.contains("Loadout Save Port Occupancy") || text.contains("Loadout Save Entries") {
            break;
        }
        let Some(item) = LOADOUT_ITEM_RE.captures(&pl.rest) else {
            break;
        };
        let action = &item[1];
        let class = item[3].to_string();
        let port = item[5].to_string();
        let slot = match changes.iter_mut().find(|change| change.port == port) {
            Some(change) => change,
            None => {
                changes.push(LoadoutChange {
                    port,
                    removed: None,
                    added: None,
                });
                changes.last_mut().unwrap()
            }
        };
        if action == "Detach" {
            slot.removed = Some(class);
        } else {
            slot.added = Some(class);
        }
        j += 1;
    }
    if changes.is_empty() {
        return;
    }
    let mut event = make_event(
        ts.max(0) as u64,
        iso,
        "loadout",
        "配装调整",
        format!("更换 {} 个组件", changes.len()),
        parser.current,
    );
    event.entity_id = Some(parent);
    event.changes = changes;
    parser.record(event);
}

fn handle_claim(parser: &mut LogParser, ts: i64, iso: &str, rest: &str) {
    if let Some(cap) = CLAIM_RE.captures(rest) {
        let request_id = cap[1].to_string();
        let expedited = &cap[3] == "1";
        let mut event = make_event(
            ts.max(0) as u64,
            iso,
            "claim",
            "载具保险索赔",
            if expedited {
                "加急索赔".to_string()
            } else {
                "标准索赔".to_string()
            },
            parser.current,
        );
        event.request_id = Some(request_id.clone());
        parser.claim_index.insert(request_id, parser.timeline.len());
        parser.record(event);
        return;
    }
    if let Some(cap) = CLAIM_RESP_RE.captures(rest) {
        let request_id = cap[1].to_string();
        let result = cap[2].to_string();
        if let Some(index) = parser.claim_index.get(&request_id).copied() {
            if let Some(event) = parser.timeline.get_mut(index) {
                event.status = Some(result.clone());
                let suffix = if result.eq_ignore_ascii_case("success") {
                    "服务端已受理"
                } else {
                    "服务端未受理"
                };
                event.detail = format!("{} · {suffix}（{result}）", event.detail);
            }
        }
    }
}

fn parse_log_text(text: &str) -> (GameLogMeta, Vec<PuSession>, Vec<TimelineEvent>, Vec<VehicleSummary>, GameLogStats) {
    let parsed = parse_lines(text);
    let line_count = parsed.len();
    let (player_name, player_geid) = extract_identity(&parsed);
    let mut meta = GameLogMeta {
        player_name,
        player_geid: player_geid.clone(),
        ..Default::default()
    };
    for pl in parsed.iter().flatten() {
        if meta.build.is_none() {
            if let Some(cap) = BUILD_RE.captures(&pl.rest) {
                meta.build = Some(cap[1].to_string());
            }
        }
        if meta.game_version.is_none() {
            if let Some(cap) = GAMEVER_RE.captures(&pl.rest) {
                meta.game_version = Some(cap[1].to_string());
            }
        }
        if meta.host_cpu.is_none() {
            if let Some(cap) = CPU_RE.captures(&pl.rest) {
                meta.host_cpu = Some(cap[1].trim().to_string());
            }
        }
        if meta.started_at_ms.is_none() && pl.rest.contains("Log started on") {
            meta.started_at_ms = Some(pl.ts.max(0) as u64);
        }
    }

    let mut parser = LogParser::new(player_geid);
    for i in 0..parsed.len() {
        let Some(pl) = parsed[i].as_ref() else {
            continue;
        };
        let ts = pl.ts;
        let iso = pl.iso.clone();
        let rest = pl.rest.clone();
        parser.last_ts = ts;
        parser.last_iso = iso.clone();

        if rest.contains("is changing location") {
            if let Some(cap) = LOC_RE.captures(&rest) {
                parser.last_location = Some((ts, cap[4].to_string()));
            }
            continue;
        }

        if rest.contains("[CSessionManager::OnClientSpawned] Spawned!") {
            let mut rules: Option<String> = None;
            for ahead in parsed.iter().skip(i + 1).take(60).flatten() {
                if ahead.ts - ts > 3000 {
                    break;
                }
                if let Some(cap) = GAMERULES_RE.captures(&ahead.rest) {
                    rules = Some(cap[1].to_string());
                    break;
                }
            }
            let is_pu = match rules.as_deref() {
                Some("SC_Default") => true,
                Some(_) => false,
                None => parser
                    .last_location
                    .as_ref()
                    .map(|(at, _)| ts >= *at && ts - *at <= 2000)
                    .unwrap_or(false),
            };
            if is_pu {
                parser.start_session(&parsed, i, ts, &iso);
            }
            continue;
        }

        if rest.contains("<Channel Disconnected>") && rest.contains("gamerules=\"SC_Default\"") {
            if parser.current.is_some() {
                let raw = DISC_RE
                    .captures(&rest)
                    .map(|cap| cap[1].to_string())
                    .unwrap_or_else(|| "与服务器断开连接".to_string());
                parser.close_session(ts, &iso, i, format!("离开 PU：{}", translate_disconnect_reason(&raw)));
            }
            continue;
        }
        if rest.contains("RequestFrontEnd") && rest.contains("OnLobbyPostGameUnload") && parser.current.is_some() {
            parser.close_session(ts, &iso, i, "返回主菜单".to_string());
            continue;
        }
        if rest.contains("CGame::OnDisconnected Client quitting game") && parser.current.is_some() {
            parser.close_session(ts, &iso, i, "退出游戏".to_string());
            continue;
        }

        if rest.contains("Added notification") {
            handle_notification(&mut parser, &rest, ts, &iso, i);
            continue;
        }

        if rest.contains("CVehicleMovementBase::ClearDriver") {
            let local_node = LOCAL_NODE_RE.captures(&rest).map(|cap| cap[1].to_string());
            let is_local = match (&parser.player_geid, &local_node) {
                (Some(geid), Some(node)) => geid == node,
                _ => true,
            };
            if is_local {
                if let Some(cap) = CONTROL_RE.captures(&rest) {
                    let token = cap[1].to_string();
                    let entity = cap[2].to_string();
                    let class_name = token
                        .rsplit_once('_')
                        .map(|(left, _)| left.to_string())
                        .unwrap_or_else(|| token.clone());
                    let name = class_to_vehicle_name(&class_name);
                    let session = parser.current;
                    {
                        let build = parser.touch_vehicle(&name, ts, session);
                        build.class_name = Some(class_name.clone());
                        build.entity_ids.insert(entity.clone());
                        build.control_release_count += 1;
                    }
                    parser.id_to_vehicle.insert(entity.clone(), name.clone());
                    let mut event = make_event(
                        ts.max(0) as u64,
                        &iso,
                        "control-release",
                        "释放驾驶控制",
                        format!("离开驾驶位 · 载具实体 #{entity}"),
                        session,
                    );
                    event.vehicle = Some(name);
                    event.entity_id = Some(entity);
                    parser.record(event);
                }
            }
            continue;
        }

        if rest.contains("Carriage movement state changing") && rest.contains("Journey complete") {
            if let Some(next) = parsed.iter().skip(i + 1).take(3).flatten().next() {
                if let Some(cap) = TRANSPORT_MANAGER_RE.captures(&next.rest) {
                    let manager = cap[1]
                        .trim()
                        .trim_start_matches("TransportManager_")
                        .to_string();
                    let label = transport_label(&manager);
                    let mut event = make_event(
                        ts.max(0) as u64,
                        &iso,
                        "transport",
                        "站内交通抵达",
                        label,
                        parser.current,
                    );
                    event.manager = Some(manager);
                    parser.record(event);
                }
            }
            continue;
        }

        if rest.contains("SetVehicleSpawningInformations") {
            if let Some(cap) = SPAWN_RE.captures(&rest) {
                let entity = cap[1].to_string();
                let mut landing = rest
                    .split("LandingArea:")
                    .nth(1)
                    .unwrap_or("")
                    .trim()
                    .to_string();
                if let Some(next) = parsed.iter().skip(i + 1).take(2).flatten().next() {
                    if (next.ts - ts).abs() <= 50 {
                        let cont = next
                            .rest
                            .split(" [Team")
                            .next()
                            .unwrap_or("")
                            .trim_start_matches(|ch: char| ch == '\u{FFFD}' || ch.is_whitespace())
                            .trim_end();
                        if !cont.is_empty() {
                            landing.push_str(cont);
                        }
                    }
                }
                let detail = if landing.is_empty() {
                    "从机库出货".to_string()
                } else {
                    format!("机库出货 · {}", landing)
                };
                let mut event = make_event(
                    ts.max(0) as u64,
                    &iso,
                    "vehicle-spawn",
                    "载具出货",
                    detail,
                    parser.current,
                );
                event.entity_id = Some(entity);
                parser.record(event);
            }
            continue;
        }

        if rest.contains("LandingArea_UnregisterFromExternalSystems_StowingVehicle") {
            let tail = rest.split("ON UNREGISTER").nth(1).unwrap_or(&rest);
            let area = LANDING_RE.captures(tail).map(|cap| cap[1].to_string());
            let entity = STOW_ENTITY_RE.captures(&rest).map(|cap| cap[1].to_string());
            let detail = match area.as_deref() {
                Some(area) => format!("停靠点 {}", friendly_landing_area(area)),
                None => "载具已收回机库".to_string(),
            };
            let mut event = make_event(
                ts.max(0) as u64,
                &iso,
                "vehicle-stow",
                "载具入库",
                detail,
                parser.current,
            );
            event.entity_id = entity;
            parser.record(event);
            continue;
        }

        if rest.contains("Loadout Save Entries") {
            handle_loadout(&mut parser, &parsed, i, ts, &iso, &rest);
            continue;
        }

        if rest.contains("Claim request sent") || rest.contains("RmTokenResponseClaim") {
            handle_claim(&mut parser, ts, &iso, &rest);
            continue;
        }
    }

    let last_ts = parsed.iter().flatten().map(|pl| pl.ts).max().unwrap_or(0);
    let last_iso = parser.last_iso.clone();
    let (sessions, timeline, vehicles, mut stats) =
        parser.finalize(&parsed, line_count, last_ts, &last_iso);
    meta.last_timestamp_ms = if last_ts > 0 { Some(last_ts.max(0) as u64) } else { None };
    stats.total_lines = line_count as u32;
    (meta, sessions, timeline, vehicles, stats)
}

fn log_notes() -> Vec<String> {
    vec![
        "Game.log 不记录玩家世界坐标；本页依据区域通知、载具频道、驾驶控制、站内交通、配装与索赔记录重建行程，并非连续坐标轨迹。".to_string(),
        "时间戳为日志原始 UTC 时间，界面按本机时区显示；会话、区域与载具名称由日志推断。".to_string(),
        "日志只包含当前（或最近一次）游戏运行；每次启动游戏都会覆盖 Game.log，历史行程请自行保留日志副本。".to_string(),
        "所有解析都在本机完成，不会上传日志或玩家信息。".to_string(),
    ]
}

/// Read and analyze `<root>/Game.log` (read-only).
#[tauri::command]
pub async fn analyze_game_log(root: String) -> Result<GameLogReport, String> {
    tauri::async_runtime::spawn_blocking(move || analyze_game_log_inner(&root))
        .await
        .map_err(|error| format!("解析 Game.log 的后台任务失败：{error}"))?
}

fn analyze_game_log_inner(root: &str) -> Result<GameLogReport, String> {
    let dir = resolve_game_root(root)?;
    let log_path = dir.join("Game.log");
    let meta = fs::metadata(&log_path)
        .map_err(|_| format!("未找到 Game.log：{}。请先进入一次游戏，游戏会将日志写入安装目录。", strip_verbatim(&log_path)))?;
    if !meta.is_file() {
        return Err(format!("Game.log 不是文件：{}", strip_verbatim(&log_path)));
    }
    if meta.len() > 256 * 1024 * 1024 {
        return Err("Game.log 超过 256 MB，已停止读取。".to_string());
    }
    let bytes = fs::read(&log_path).map_err(|error| format!("读取 Game.log 失败：{error}"))?;
    let sha256 = sha256_bytes(&bytes);
    let modified_ms = file_mtime_ms(&meta);
    let text = String::from_utf8_lossy(&bytes).to_string();
    let (log_meta, sessions, timeline, vehicles, stats) = parse_log_text(&text);
    Ok(GameLogReport {
        path: strip_verbatim(&log_path),
        file_size: meta.len(),
        modified_ms,
        sha256,
        generated_at_ms: now_ms(),
        meta: log_meta,
        stats,
        sessions,
        timeline,
        vehicles,
        notes: log_notes(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    const SAMPLE: &str = concat!(
        "<2026-12-29T11:57:29.249Z> BackupNameAttachment=\" Build(13486822) 29 Dec 26 (19 57 15)\"  -- used by backup system\n",
        "<2026-12-29T11:57:29.249Z> Log started on Tue Dec 29 11:57:29 2026\n",
        "<2026-12-29T11:57:29.249Z> FileVersion: 5.0.205.51942\n",
        "<2026-12-29T11:57:29.249Z> Host CPU: Test CPU\n",
        "<2026-12-29T11:58:00.782Z> [CSessionManager::OnClientSpawned] Spawned!\n",
        "<2026-12-29T11:58:00.784Z> [Notice] <X> gamerules=\"SC_Frontend\"\n",
        "<2026-12-29T11:59:37.483Z> [Notice] <Update Inventory Location> Player [Tester] is changing location. Landing [0] -> [2273540638]. Location [0] -> [2273540638]. Pending [0]\n",
        "<2026-12-29T11:59:37.485Z> [Notice] <SHUDEvent_OnNotification> Added notification \"进入监管区域: \" [0] to queue.\n",
        "<2026-12-29T11:59:37.486Z> [CSessionManager::OnClientSpawned] Spawned!\n",
        "<2026-12-29T11:59:37.488Z> [Notice] <X> client node 204751673215 gamerules=\"SC_Default\"\n",
        "<2026-12-29T11:59:45.289Z> [Notice] <SHUDEvent_OnNotification> Added notification \"进入弧光星管辖区: \" [1] to queue.\n",
        "<2026-12-29T12:00:10.000Z> [Notice] <SHUDEvent_OnNotification> Added notification \"你已加入 频道 'Anvil HM6 Auxilia : Tester' 。\n",
        "<2026-12-29T12:00:10.000Z> : \" [2] to queue.\n",
        "<2026-12-29T12:00:30.625Z> [Notice] <Loadout Save Entries> The loadout save of entity 1056427736249 in inventory 204751673215:Location:2273540638 has 1 attach entries and 1 detach entries from the editor:\n",
        "<2026-12-29T12:00:30.625Z>    Detach EntityId[1056427736256], EntityClass[COOL_JSPN_S00_FrostStarSL_SCItem], Parent[1056427736249], Port[hardpoint_cooler], PortCrc[1], InLastSaveMap[yes]\n",
        "<2026-12-29T12:00:30.625Z>    Attach EntityId[931809711030], EntityClass[COOL_WCPR_S00_Tepilo_SCItem], Parent[1056427736249], Port[hardpoint_cooler], PortCrcSent[1], PortCrcOfItem[1]\n",
        "<2026-12-29T12:01:15.907Z> [Notice] <X> SetVehicleSpawningInformations - VehicleEntityId: [1056427736249], LandingArea: Tester的\n",
        "<2026-12-29T12:01:15.907Z> \u{FFFD}大型机库 [Team_GameServices][ASOP]\n",
        "<2026-12-29T12:07:58.846Z> [Notice] <Vehicle Control Flow> CVehicleMovementBase::ClearDriver: Local client node [204751673215] releasing control token for 'ANVL_Auxilia_1056427736249' [1056427736249] [Team_CGP4][Vehicle]\n",
        "<2026-12-29T12:10:00.000Z> [Notice] <SHUDEvent_OnNotification> Added notification \"你退出了 频道 'Anvil HM6 Auxilia : Tester' 。\n",
        "<2026-12-29T12:10:00.000Z> : \" [3] to queue.\n",
        "<2026-12-29T12:11:00.000Z> [Notice] <Carriage movement state changing> [TRANSPORT] Movement state changing from (TraverseSpline) to (Idle) for reason (Journey complete)\n",
        "<2026-12-29T12:11:00.000Z> LOGGER: on data carriage [990737860528] on manager (TransportManager_Area18_Train_A)[990483759066]\n",
        "<2026-12-29T12:11:30.000Z> [Notice] <LandingArea_UnregisterFromExternalSystems_StowingVehicle> [STOWING ON UNREGISTER] LandingArea_ShipElevator_HangarSmallFront_{GUID} [1] - Attempting to stow current vehicle [1060000000001] due to landing area unregistering.\n",
        "<2026-12-29T12:11:40.000Z> [Notice] <Claim request sent> Sending claim request [4ba8c208-6d62-17c9-bb9b-40fdb8007f92] to server for entitlement [urn:test]. Expedited: 0\n",
        "<2026-12-29T12:11:42.000Z> [Notice] <RmTokenResponseClaim> Received claim response [4ba8c208-6d62-17c9-bb9b-40fdb8007f92] from server, result: Success\n",
        "<2026-12-29T12:12:38.340Z> [Notice] <Channel Disconnected> cause=30016 reason=\"Remote Disconnect - Player requested disconnect\" viewState=eCVS_InGame map=\"megamap\" gamerules=\"SC_Default\" hostType=\"Replicant\"\n",
        "<2026-12-29T12:12:38.368Z> [CSessionManager::RequestFrontEnd] Started - RequestFrontEndReason=\"OnLobbyPostGameUnload\"!\n",
        "<2026-12-29T12:12:44.668Z> [CSessionManager::OnClientSpawned] Spawned!\n",
        "<2026-12-29T12:12:44.670Z> [Notice] <X> gamerules=\"SC_Frontend\"\n",
    );

    #[test]
    fn parses_sessions_route_and_operations() {
        let (meta, sessions, timeline, vehicles, stats) = parse_log_text(SAMPLE);
        assert_eq!(meta.build.as_deref(), Some("13486822"));
        assert_eq!(meta.player_name.as_deref(), Some("Tester"));
        assert_eq!(stats.pu_sessions, 1);
        assert_eq!(sessions.len(), 1);
        assert_eq!(sessions[0].area.as_deref(), Some("Area18"));
        assert_eq!(sessions[0].start_location_id.as_deref(), Some("2273540638"));
        assert!(sessions[0].ended);
        assert_eq!(sessions[0].duration_ms, 780_854);

        let kinds: Vec<&str> = timeline.iter().map(|event| event.kind.as_str()).collect();
        assert_eq!(kinds.first(), Some(&"area-enter"));
        assert!(kinds.contains(&"vehicle-board"));
        assert!(kinds.contains(&"loadout"));
        assert!(kinds.contains(&"vehicle-spawn"));
        assert!(kinds.contains(&"control-release"));
        assert!(kinds.contains(&"vehicle-leave"));
        assert!(kinds.contains(&"transport"));
        assert!(kinds.contains(&"vehicle-stow"));
        assert!(kinds.contains(&"claim"));
        assert_eq!(kinds.last(), Some(&"session-end"));

        let loadout = timeline.iter().find(|e| e.kind == "loadout").unwrap();
        assert_eq!(loadout.changes.len(), 1);
        assert_eq!(loadout.changes[0].port, "hardpoint_cooler");
        assert_eq!(loadout.changes[0].removed.as_deref(), Some("COOL_JSPN_S00_FrostStarSL_SCItem"));
        assert_eq!(loadout.changes[0].added.as_deref(), Some("COOL_WCPR_S00_Tepilo_SCItem"));

        let spawn = timeline.iter().find(|e| e.kind == "vehicle-spawn").unwrap();
        assert_eq!(spawn.vehicle.as_deref(), Some("HM6 Auxilia"));
        assert_eq!(spawn.detail, "机库出货 · Tester的大型机库");

        let claim = timeline.iter().find(|e| e.kind == "claim").unwrap();
        assert_eq!(claim.status.as_deref(), Some("Success"));

        assert_eq!(vehicles.len(), 1);
        assert_eq!(vehicles[0].name, "HM6 Auxilia");
        assert_eq!(vehicles[0].board_count, 1);
        assert_eq!(vehicles[0].leave_count, 1);
        assert_eq!(vehicles[0].control_release_count, 1);
        assert_eq!(vehicles[0].spawn_count, 1);
        assert_eq!(vehicles[0].boarded_duration_ms, 590_000);
        assert_eq!(stats.claims, 1);
        assert_eq!(stats.loadout_changes, 1);
        assert_eq!(stats.transport_rides, 1);
        assert_eq!(stats.channel_changes, 2);
    }

    #[test]
    fn vehicle_names_are_canonical() {
        assert_eq!(canonical_vehicle_name("Anvil HM6 Auxilia"), "HM6 Auxilia");
        assert_eq!(canonical_vehicle_name("Greycat MTC"), "MTC");
        assert_eq!(class_to_vehicle_name("ANVL_Auxilia"), "HM6 Auxilia");
        assert_eq!(class_to_vehicle_name("DRAK_Cutter"), "Cutter");
    }
}
