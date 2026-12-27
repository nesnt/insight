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
    let base = lower.strip_suffix(".exe").unwrap_or(&lower);
    const PROTECTED: &[&str] = &[
        "explorer",
        "svchost",
        "csrss",
        "winlogon",
        "wininit",
        "smss",
        "dwm",
        "taskmgr",
        "lsass",
        "services",
        "system",
        "sihost",
        "ctfmon",
        "fontdrvhost",
        "audiodg",
        "conhost",
        "startmenuexperiencehost",
        "shellexperiencehost",
        "searchhost",
        "searchapp",
        "searchui",
        "lockapp",
        "textinputhost",
        "runtimebroker",
        "applicationframehost",
        "windows shell experience host",
        "windows start experience host",
        "focus-assistant",
        "lensa-fokus",
        "lensa fokus",
    ];
    PROTECTED.iter().any(|p| {
        base == *p
            || lower == *p
            || lower.contains("lensa fokus")
            || lower.contains("startmenuexperience")
            || lower.contains("shellexperience")
            || lower.contains("searchhost")
            || lower.contains("searchapp")
            || lower.contains("textinputhost")
    })
}

fn is_browser_app(app_name: &str) -> bool {
    let lower = app_name.trim().to_lowercase();
    const BROWSERS: &[&str] = &[
        "chrome",
        "google chrome",
        "chromium",
        "msedge",
        "microsoft edge",
        "edge",
        "brave",
        "firefox",
        "mozilla firefox",
        "opera",
        "vivaldi",
        "arc",
        "zen",
    ];
    BROWSERS.iter().any(|b| lower == *b || lower.contains(b))
}

#[cfg(target_os = "windows")]
fn close_browser_tab_or_window_windows(
    process_id: u64,
    app_name: &str,
    window_title: &str,
    close_mode: &str,
) -> Result<String, String> {
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    let ps_script = r#"
$ErrorActionPreference = 'Stop'
$targetPid = [uint32]$env:LF_PID
$targetTitle = $env:LF_TITLE
$mode = $env:LF_MODE

Add-Type @"
using System;
using System.Text;
using System.Runtime.InteropServices;

public static class LfWin {
    public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
    [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);
    [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowTextLength(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] public static extern short GetAsyncKeyState(int vKey);
    [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
    [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr hWnd, uint Msg, IntPtr wParam, IntPtr lParam);
    [DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);

    public const uint WM_CLOSE = 0x0010;
    public const int SW_RESTORE = 9;
    public const byte VK_CONTROL = 0x11;
    public const byte VK_W = 0x57;
    public const int VK_MENU = 0x12;
    public const int VK_LWIN = 0x5B;
    public const int VK_RWIN = 0x5C;
    public const uint KEYEVENTF_KEYUP = 0x0002;

    public static bool IsSystemKeyHeld() {
        return (GetAsyncKeyState(VK_MENU) & 0x8000) != 0
            || (GetAsyncKeyState(VK_LWIN) & 0x8000) != 0
            || (GetAsyncKeyState(VK_RWIN) & 0x8000) != 0;
    }

    public static string ReadTitle(IntPtr hWnd) {
        int len = GetWindowTextLength(hWnd);
        if (len <= 0) return "";
        var sb = new StringBuilder(len + 1);
        GetWindowText(hWnd, sb, sb.Capacity);
        return sb.ToString();
    }

    public static IntPtr FindMatch(uint pid, string expected) {
        IntPtr exact = IntPtr.Zero;
        IntPtr partial = IntPtr.Zero;
        string expLower = (expected ?? "").Trim().ToLowerInvariant();
        EnumWindows((hWnd, lParam) => {
            if (!IsWindowVisible(hWnd)) return true;
            uint winPid = 0;
            GetWindowThreadProcessId(hWnd, out winPid);
            if (winPid != pid) return true;
            string t = ReadTitle(hWnd).Trim();
            if (string.IsNullOrEmpty(t)) return true;
            string tl = t.ToLowerInvariant();
            if (!string.IsNullOrEmpty(expLower)) {
                if (tl == expLower) { exact = hWnd; return false; }
                if (partial == IntPtr.Zero && (tl.Contains(expLower) || expLower.Contains(tl))) {
                    partial = hWnd;
                }
            }
            return true;
        }, IntPtr.Zero);
        return exact != IntPtr.Zero ? exact : partial;
    }
}
"@

$hwnd = [LfWin]::FindMatch($targetPid, $targetTitle)
if ($hwnd -eq [IntPtr]::Zero) {
    Write-Output "NOT_FOUND"
    exit 0
}

if ($mode -eq "window") {
    [void][LfWin]::PostMessage($hwnd, [LfWin]::WM_CLOSE, [IntPtr]::Zero, [IntPtr]::Zero)
    Write-Output "CLOSED_WINDOW"
    exit 0
}

if ([LfWin]::IsSystemKeyHeld()) {
    Write-Output "USER_BUSY"
    exit 0
}

if ([LfWin]::IsIconic($hwnd)) {
    [void][LfWin]::ShowWindow($hwnd, [LfWin]::SW_RESTORE)
}
[void][LfWin]::SetForegroundWindow($hwnd)
Start-Sleep -Milliseconds 120

if ([LfWin]::IsSystemKeyHeld() -or [LfWin]::GetForegroundWindow() -ne $hwnd) {
    Write-Output "NOT_FOREGROUND"
    exit 0
}

$currentTitle = [LfWin]::ReadTitle($hwnd).Trim()
$expLower = if ($null -eq $targetTitle) { "" } else { $targetTitle.Trim().ToLowerInvariant() }
$curLower = $currentTitle.ToLowerInvariant()
if ($expLower -ne "" -and $curLower -ne $expLower -and -not ($curLower.Contains($expLower) -or $expLower.Contains($curLower))) {
    Write-Output "TITLE_CHANGED"
    exit 0
}

[LfWin]::keybd_event([LfWin]::VK_CONTROL, 0, 0, [UIntPtr]::Zero)
[LfWin]::keybd_event([LfWin]::VK_W, 0, 0, [UIntPtr]::Zero)
Start-Sleep -Milliseconds 30
[LfWin]::keybd_event([LfWin]::VK_W, 0, [LfWin]::KEYEVENTF_KEYUP, [UIntPtr]::Zero)
[LfWin]::keybd_event([LfWin]::VK_CONTROL, 0, [LfWin]::KEYEVENTF_KEYUP, [UIntPtr]::Zero)
Write-Output "CLOSED_TAB"
"#;

    let output = Command::new("powershell")
        .args(["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", ps_script])
        .env("LF_PID", process_id.to_string())
        .env("LF_TITLE", window_title)
        .env("LF_MODE", close_mode)
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|e| format!("Gagal menjalankan kontrol tab browser: {e}"))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        return Err(if stderr.is_empty() {
            format!("Gagal menutup tab/jendela {app_name}.")
        } else {
            stderr
        });
    }

    let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
    match stdout.as_str() {
        "CLOSED_TAB" => Ok(format!(
            "Tab distraksi di {app_name} ditutup (tab & jendela lain tetap aman)."
        )),
        "CLOSED_WINDOW" => Ok(format!(
            "Jendela distraksi di {app_name} ditutup (jendela lain tetap aman)."
        )),
        "TITLE_CHANGED" => Err(format!(
            "Tab aktif di {app_name} sudah berubah, penutupan dibatalkan agar tidak salah tutup."
        )),
        "USER_BUSY" | "NOT_FOREGROUND" => Err(format!(
            "Penutupan tab {app_name} ditunda karena fokus sistem (Start Menu / Alt+Tab) sedang aktif."
        )),
        _ => Err(format!(
            "Tab/jendela \"{window_title}\" di {app_name} tidak ditemukan (mungkin sudah ditutup)."
        )),
    }
}

#[tauri::command]
pub fn close_distracting_app(
    process_id: u64,
    app_name: String,
    window_title: Option<String>,
    close_mode: Option<String>,
) -> Result<String, String> {
    if is_protected_process(process_id, &app_name) {
        return Err(format!(
            "Proses sistem/dilindungi ({app_name}) tidak dapat ditutup otomatis."
        ));
    }

    #[cfg(target_os = "windows")]
    {
        if is_browser_app(&app_name) {
            let title = window_title.unwrap_or_default();
            if !title.trim().is_empty() {
                let mode = match close_mode.as_deref() {
                    Some("window") => "window",
                    _ => "tab",
                };
                return close_browser_tab_or_window_windows(process_id, &app_name, &title, mode);
            }
        }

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
        let _ = (window_title, close_mode);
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
