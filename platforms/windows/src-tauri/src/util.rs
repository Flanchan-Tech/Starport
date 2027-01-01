//! Small shared helpers for the Windows-native game tools.

use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::Path;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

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

/// Return whether an executable with this image name is currently running.
///
/// Windows' `tasklist.exe` goes through WMI (`framedynos.dll`); when the WMI
/// service is busy or unhealthy that command can stall for minutes. We use
/// the native Toolhelp snapshot instead: no WMI, no child process and no
/// redirected pipes, so there is nothing here that can wait on the network,
/// a console host or another service.
#[cfg(windows)]
pub fn process_exists_by_name(image_name: &str) -> Result<bool, String> {
    use windows_sys::Win32::Foundation::{CloseHandle, INVALID_HANDLE_VALUE};
    use windows_sys::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W,
        TH32CS_SNAPPROCESS,
    };

    // SAFETY: the snapshot handle is checked for INVALID_HANDLE_VALUE and is
    // closed before returning. `entry` is initialized by the OS before it is
    // read, with `dwSize` set to the structure's own size as required.
    let snapshot = unsafe { CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) };
    if snapshot == INVALID_HANDLE_VALUE {
        return Err(std::io::Error::last_os_error().to_string());
    }

    let wanted = image_name.trim();
    let mut entry: PROCESSENTRY32W = unsafe { std::mem::zeroed() };
    entry.dwSize = std::mem::size_of::<PROCESSENTRY32W>() as u32;
    let mut found = false;
    unsafe {
        let mut has_entry = Process32FirstW(snapshot, &mut entry) != 0;
        while has_entry {
            let end = entry
                .szExeFile
                .iter()
                .position(|unit| *unit == 0)
                .unwrap_or(entry.szExeFile.len());
            let name = String::from_utf16_lossy(&entry.szExeFile[..end]);
            if name.eq_ignore_ascii_case(wanted) {
                found = true;
                break;
            }
            has_entry = Process32NextW(snapshot, &mut entry) != 0;
        }
        CloseHandle(snapshot);
    }
    Ok(found)
}

/// Detect a running Star Citizen game process on Windows. The native snapshot
/// is wrapped in a hard timeout so a pathological system call can never keep
/// a game-tool page (or a write guard) waiting forever. If the probe fails or
/// times out the caller is told via the warning instead of being blocked.
pub fn check_game_running() -> (bool, Option<String>) {
    #[cfg(windows)]
    {
        let (sender, receiver) = std::sync::mpsc::channel();
        let spawned = std::thread::Builder::new()
            .name("starport-process-check".to_string())
            .spawn(move || {
                let _ = sender.send(process_exists_by_name("StarCitizen.exe"));
            });
        match spawned {
            Ok(_) => match receiver.recv_timeout(Duration::from_secs(3)) {
                Ok(Ok(found)) => (found, None),
                Ok(Err(error)) => (false, Some(format!("无法检查游戏进程：{error}"))),
                Err(_) => (
                    false,
                    Some("检查游戏进程超时（3 秒），本次跳过运行状态检测。".to_string()),
                ),
            },
            Err(error) => (
                false,
                Some(format!("无法启动游戏进程检测线程：{error}")),
            ),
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

    #[cfg(windows)]
    #[test]
    fn native_process_enumeration_finds_current_process() {
        let exe = std::env::current_exe().expect("current exe");
        let name = exe
            .file_name()
            .expect("exe file name")
            .to_string_lossy()
            .to_string();
        assert!(
            process_exists_by_name(&name).expect("native process snapshot"),
            "current test process {name} should be visible to Toolhelp"
        );
        assert!(
            process_exists_by_name(&name.to_uppercase()).expect("native process snapshot"),
            "image-name matching should be case-insensitive"
        );
        assert!(
            !process_exists_by_name("starport-does-not-exist-9f3a.exe")
                .expect("native process snapshot"),
            "a bogus image name must not match"
        );
    }

    #[cfg(windows)]
    #[test]
    fn game_process_check_is_bounded() {
        let started = std::time::Instant::now();
        let (_running, warning) = check_game_running();
        assert!(
            started.elapsed() < Duration::from_secs(5),
            "check_game_running must return within its hard timeout"
        );
        assert!(warning.is_none(), "native process check failed: {warning:?}");
    }
}
