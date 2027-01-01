//! Small shared helpers for the Windows-native game tools.

use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

use sha2::{Digest, Sha256};

pub fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

pub fn hex_lower(bytes: &[u8]) -> String {
    let mut out = String::with_capacity(bytes.len() * 2);
    for b in bytes {
        out.push_str(&format!("{b:02x}"));
    }
    out
}

pub fn sha256_bytes(bytes: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(bytes);
    hex_lower(&hasher.finalize())
}

pub fn sha256_file(path: &Path) -> Result<String, String> {
    let mut file = File::open(path).map_err(|error| format!("无法读取 {}：{error}", path.display()))?;
    let mut hasher = Sha256::new();
    let mut buffer = [0u8; 1024 * 128];
    loop {
        let read = file
            .read(&mut buffer)
            .map_err(|error| format!("读取 {} 失败：{error}", path.display()))?;
        if read == 0 {
            break;
        }
        hasher.update(&buffer[..read]);
    }
    Ok(hex_lower(&hasher.finalize()))
}

pub fn file_mtime_ms(meta: &fs::Metadata) -> Option<u64> {
    meta.modified()
        .ok()
        .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
}

/// Canonical Windows paths come back with a `\\?\` prefix. Strip it for UI
/// display while keeping the same path semantics.
pub fn strip_verbatim(path: &Path) -> String {
    let text = path.to_string_lossy().to_string();
    if let Some(rest) = text.strip_prefix(r"\\?\") {
        rest.to_string()
    } else {
        text
    }
}

/// Convert an ISO-8601 UTC timestamp (the format written by Game.log) to Unix
/// milliseconds. Returns `None` for malformed input.
pub fn iso_to_ms(year: i64, month: u32, day: u32, hour: u32, minute: u32, second: u32, millis: u32) -> Option<i64> {
    if !(1..=12).contains(&month) || !(1..=31).contains(&day) || hour > 23 || minute > 59 || second > 60 {
        return None;
    }
    Some(days_from_civil(year, month, day) * 86_400_000
        + hour as i64 * 3_600_000
        + minute as i64 * 60_000
        + second as i64 * 1_000
        + millis as i64)
}

fn days_from_civil(year: i64, month: u32, day: u32) -> i64 {
    let year = if month <= 2 { year - 1 } else { year };
    let era = if year >= 0 { year } else { year - 399 } / 400;
    let yoe = (year - era * 400) as u64;
    let mp = if month > 2 { month - 3 } else { month + 9 } as u64;
    let doy = (153 * mp + 2) / 5 + day as u64 - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146_097 + doe as i64 - 719_468
}

fn civil_from_days(days: i64) -> (i64, u32, u32) {
    let z = days + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = (z - era * 146_097) as u64;
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    let year = yoe as i64 + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = doy - (153 * mp + 2) / 5 + 1;
    let month = if mp < 10 { mp + 3 } else { mp - 9 };
    (if month <= 2 { year + 1 } else { year }, month as u32, day as u32)
}

/// UTC timestamp safe for file names, e.g. `20261229-213421-123`.
pub fn format_stamp(ms: u64) -> String {
    let days = (ms / 86_400_000) as i64;
    let rem = ms % 86_400_000;
    let (year, month, day) = civil_from_days(days);
    let hour = rem / 3_600_000;
    let minute = (rem % 3_600_000) / 60_000;
    let second = (rem % 60_000) / 1_000;
    let millis = rem % 1_000;
    format!("{year:04}{month:02}{day:02}-{hour:02}{minute:02}{second:02}-{millis:03}")
}

/// Write `bytes` to a temporary sibling file and move it over the target.
/// `fs::rename` on Windows uses MoveFileEx with MOVEFILE_REPLACE_EXISTING, so
/// this replaces an existing file without leaving a truncated one behind.
pub fn write_atomic(path: &Path, bytes: &[u8]) -> Result<(), String> {
    let parent = path
        .parent()
        .ok_or_else(|| format!("无法确定目标目录：{}", path.display()))?;
    fs::create_dir_all(parent).map_err(|error| format!("无法创建目录 {}：{error}", parent.display()))?;
    let name = path
        .file_name()
        .map(|value| value.to_string_lossy().to_string())
        .unwrap_or_else(|| "file".to_string());
    let tmp = parent.join(format!(".{name}.starport-{}.tmp", std::process::id()));
    let write_result = (|| -> Result<(), String> {
        let mut file = File::create(&tmp).map_err(|error| format!("无法创建临时文件 {}：{error}", tmp.display()))?;
        file.write_all(bytes)
            .map_err(|error| format!("写入 {} 失败：{error}", tmp.display()))?;
        file.sync_all()
            .map_err(|error| format!("刷新 {} 失败：{error}", tmp.display()))?;
        Ok(())
    })();
    if let Err(error) = write_result {
        let _ = fs::remove_file(&tmp);
        return Err(error);
    }
    if let Err(error) = fs::rename(&tmp, path) {
        let _ = fs::remove_file(&tmp);
        return Err(format!("替换 {} 失败：{error}", path.display()));
    }
    Ok(())
}

/// Read a `key = value` line from a Crystal/Star Citizen `.cfg` file. Comments
/// (`#`, `;`, `//`) and similarly-prefixed keys such as `g_languageAudio` are
/// ignored unless they match exactly.
pub fn read_cfg_value(text: &str, key: &str) -> Option<String> {
    for line in text.lines() {
        let trimmed = line.trim().trim_start_matches('\u{feff}');
        if trimmed.is_empty()
            || trimmed.starts_with('#')
            || trimmed.starts_with(';')
            || trimmed.starts_with("//")
        {
            continue;
        }
        if let Some((name, value)) = trimmed.split_once('=') {
            if name.trim().eq_ignore_ascii_case(key) {
                return Some(value.trim().to_string());
            }
        }
    }
    None
}

/// Detect a running Star Citizen game process on Windows. Uses `tasklist`
/// with a hidden console; if the probe itself fails, the caller is told via
/// the warning instead of being blocked by a broken environment.
pub fn check_game_running() -> (bool, Option<String>) {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        let output = std::process::Command::new("tasklist")
            .args(["/FI", "IMAGENAME eq StarCitizen.exe", "/NH", "/FO", "CSV"])
            .creation_flags(CREATE_NO_WINDOW)
            .output();
        match output {
            Ok(out) => {
                let text = String::from_utf8_lossy(&out.stdout).to_lowercase();
                (text.contains("starcitizen.exe"), None)
            }
            Err(error) => (false, Some(format!("无法检查游戏进程：{error}"))),
        }
    }
    #[cfg(not(windows))]
    {
        (false, Some("仅 Windows 支持游戏进程检测".to_string()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn iso_roundtrip_timestamp() {
        let ms = iso_to_ms(2026, 12, 29, 11, 57, 29, 249).unwrap();
        assert_eq!(ms, 1_798_545_449_249);
        assert_eq!(format_stamp(ms as u64), "20261229-115729-249");
        let parts = civil_from_days(ms.div_euclid(86_400_000));
        assert_eq!(parts, (2026, 12, 29));
    }

    #[test]
    fn reads_exact_cfg_key() {
        let text = "g_language = chinese_(simplified)\ng_languageAudio = english\n";
        assert_eq!(read_cfg_value(text, "g_language").as_deref(), Some("chinese_(simplified)"));
        assert_eq!(read_cfg_value(text, "g_languageAudio").as_deref(), Some("english"));
        assert_eq!(read_cfg_value("# g_language = english\n", "g_language"), None);
    }
}
