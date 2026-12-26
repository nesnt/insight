mod capture;
mod tracker;

use capture::capture_screen_base64;
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Manager, PhysicalPosition, WindowEvent,
};
use tracker::{
    close_distracting_app, get_current_active_window, spawn_window_tracker, TrackerState,
};

fn position_overlay_bottom_right(app: &tauri::AppHandle) {
    if let Some(overlay) = app.get_webview_window("overlay") {
        let _ = overlay.set_ignore_cursor_events(true);
        if let Ok(Some(monitor)) = overlay.primary_monitor() {
            let screen = monitor.size();
            let scale = monitor.scale_factor();
            let win_w = (364.0 * scale).round() as i32;
            let win_h = (430.0 * scale).round() as i32;
            let margin_x = (16.0 * scale).round() as i32;
            let margin_y = (48.0 * scale).round() as i32;
            let x = (screen.width as i32 - win_w - margin_x).max(8);
            let y = (screen.height as i32 - win_h - margin_y).max(8);
            let _ = overlay.set_position(PhysicalPosition::new(x, y));
        }
    }
}

#[tauri::command]
fn set_overlay_interactive(app: tauri::AppHandle, interactive: bool) -> Result<(), String> {
    if let Some(overlay) = app.get_webview_window("overlay") {
        overlay
            .set_ignore_cursor_events(!interactive)
            .map_err(|e| format!("Gagal mengubah status kursor overlay: {e}"))?;
    }
    Ok(())
}

#[tauri::command]
fn focus_main_dashboard(app: tauri::AppHandle) -> Result<(), String> {
    if let Some(main_win) = app.get_webview_window("main") {
        let _ = main_win.show();
        let _ = main_win.unminimize();
        main_win
            .set_focus()
            .map_err(|e| format!("Gagal memfokuskan dashboard: {e}"))?;
    }
    if let Some(overlay) = app.get_webview_window("overlay") {
        let _ = overlay.show();
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let tracker_state = TrackerState::default();

    tauri::Builder::default()
        .manage(tracker_state.clone())
        .plugin(tauri_plugin_sql::Builder::default().build())
        .plugin(tauri_plugin_store::Builder::default().build())
        .plugin(tauri_plugin_http::init())
        .invoke_handler(tauri::generate_handler![
            get_current_active_window,
            capture_screen_base64,
            set_overlay_interactive,
            focus_main_dashboard,
            close_distracting_app
        ])
        .setup(move |app| {
            let open_item = MenuItem::with_id(app, "open", "Buka Dashboard Lensa Fokus", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Keluar Aplikasi", true, None::<&str>)?;
            let tray_menu = Menu::with_items(app, &[&open_item, &quit_item])?;

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&tray_menu)
                .tooltip("Lensa Fokus: Asisten Kerja Kontekstual")
                .on_menu_event(|app_handle, event| match event.id.as_ref() {
                    "open" => {
                        let _ = focus_main_dashboard(app_handle.clone());
                    }
                    "quit" => {
                        app_handle.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        let _ = focus_main_dashboard(tray.app_handle().clone());
                    }
                });

            if let Some(default_icon) = app.default_window_icon().cloned() {
                tray_builder = tray_builder.icon(default_icon);
            }
            let _ = tray_builder.build(app)?;

            position_overlay_bottom_right(app.handle());
            spawn_window_tracker(app.handle().clone(), tracker_state.clone());

            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() == "main" {
                if let WindowEvent::CloseRequested { api, .. } = event {
                    api.prevent_close();
                    let _ = window.hide();
                    if let Some(overlay) = window.app_handle().get_webview_window("overlay") {
                        let _ = overlay.hide();
                    }
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("Gagal menjalankan aplikasi Tauri Lensa Fokus");
}
