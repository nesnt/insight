use active_win_pos_rs::get_active_window;
use serde::Serialize;
#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;
use std::process::Command;
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter};

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ActiveWindowPayload {
    pub app_name: String,
    pub window_title: String,
    pub process_id: u64,
    pub timestamp_ms: u64,
}

#[derive(Default, Clone)]
pub struct TrackerState {
    pub latest: Arc<Mutex<Option<ActiveWindowPayload>>>,
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}

fn is_self_window(process_id: u64, app_name: &str, title: &str) -> bool {
    let self_pid = std::process::id() as u64;
    if process_id == self_pid {
        return true;
    }
    let lower_app = app_name.to_lowercase();
    let lower_title = title.to_lowercase();
    lower_app.contains("focus-assistant")
        || lower_app.contains("lensa fokus")
        || lower_title == "lensa fokus overlay"
}

pub fn sample_active_window() -> Option<ActiveWindowPayload> {
    let win = get_active_window().ok()?;
    if is_self_window(win.process_id, &win.app_name, &win.title) {
        return None;
    }
    let app_name = win.app_name.trim().to_string();
    let window_title = win.title.trim().to_string();
    if app_name.is_empty() && window_title.is_empty() {
        return None;
    }
    Some(ActiveWindowPayload {
        app_name,
        window_title,
        process_id: win.process_id,
        timestamp_ms: now_ms(),
    })
}

#[tauri::command]
pub fn get_current_active_window(state: tauri::State<'_, TrackerState>) -> Option<ActiveWindowPayload> {
    if let Some(fresh) = sample_active_window() {
        if let Ok(mut guard) = state.latest.lock() {
            *guard = Some(fresh.clone());
        }
        return Some(fresh);
    }
    state.latest.lock().ok().and_then(|g| g.clone())
}

pub fn spawn_window_tracker(app: AppHandle, tracker_state: TrackerState) {
    thread::spawn(move || {
        let mut last_key: Option<(String, String)> = None;

        loop {
            if let Some(payload) = sample_active_window() {
                if let Ok(mut guard) = tracker_state.latest.lock() {
                    *guard = Some(payload.clone());
                }

                let current_key = (payload.app_name.clone(), payload.window_title.clone());
                if last_key.as_ref() != Some(&current_key) {
                    last_key = Some(current_key);
                    let _ = app.emit("active-window-changed", &payload);
                }
                let _ = app.emit("active-window-sample", &payload);
            }

            thread::sleep(Duration::from_secs(2));
        }
    });
}

fn is_protected_process(process_id: u64, app_name: &str) -> bool {
    if process_id <= 4 || process_id == std::process::id() as u64 {
        return true;
    }
    let lower = app_name.trim().to_lowercase();
    const PROTECTED: &[&str] = &[
        "explorer",
        "explorer.exe",
        "svchost",
        "svchost.exe",
        "csrss",
        "winlogon",
        "dwm",
        "taskmgr",
        "lsass",
        "services",
        "system",
        "focus-assistant",
        "lensa fokus",
    ];
    PROTECTED.iter().any(|p| lower == *p || lower.contains("lensa fokus"))
}

#[tauri::command]
pub fn close_distracting_app(process_id: u64, app_name: String) -> Result<String, String> {
    if is_protected_process(process_id, &app_name) {
        return Err(format!(
            "Proses sistem/dilindungi ({app_name}) tidak dapat ditutup otomatis."
        ));
    }

    #[cfg(target_os = "windows")]
    {
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        let output = Command::new("taskkill")
            .args(["/PID", &process_id.to_string(), "/T", "/F"])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .map_err(|e| format!("Gagal menjalankan taskkill: {e}"))?;

        if output.status.success() {
            return Ok(format!("Aplikasi {app_name} (PID {process_id}) berhasil ditutup."));
        }
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        return Err(if stderr.is_empty() {
            format!("Gagal menutup {app_name} (PID {process_id}).")
        } else {
            stderr
        });
    }

    #[cfg(not(target_os = "windows"))]
    {
        let output = Command::new("kill")
            .args(["-TERM", &process_id.to_string()])
            .output()
            .map_err(|e| format!("Gagal menjalankan kill: {e}"))?;

        if output.status.success() {
            Ok(format!("Aplikasi {app_name} (PID {process_id}) berhasil ditutup."))
        } else {
            Err(format!("Gagal menutup {app_name} (PID {process_id})."))
        }
    }
}
