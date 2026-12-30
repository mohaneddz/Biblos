use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager, PhysicalPosition, PhysicalSize, WebviewWindow, WindowEvent};

const STATE_FILE_NAME: &str = "window_state.json";
const MIN_WIDTH: u32 = 640;
const MIN_HEIGHT: u32 = 480;
const MIN_VISIBLE_OVERLAP: i32 = 80;
const SAVE_DEBOUNCE: Duration = Duration::from_millis(300);

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct WindowState {
    pub width: u32,
    pub height: u32,
    pub x: i32,
    pub y: i32,
    pub maximized: bool,
}

#[derive(Debug, Clone, Copy)]
struct MonitorRect {
    left: i32,
    top: i32,
    right: i32,
    bottom: i32,
}

impl MonitorRect {
    fn width(self) -> u32 {
        (self.right - self.left).max(0) as u32
    }

    fn height(self) -> u32 {
        (self.bottom - self.top).max(0) as u32
    }
}

struct Tracker {
    path: PathBuf,
    current: Option<WindowState>,
    last_written: Option<Instant>,
}

impl Tracker {
    fn flush(&mut self) {
        let Some(state) = &self.current else {
            return;
        };
        let _ = write_state(&self.path, state);
        self.last_written = Some(Instant::now());
    }

    fn flush_if_due(&mut self) {
        let due = self
            .last_written
            .map(|t| t.elapsed() >= SAVE_DEBOUNCE)
            .unwrap_or(true);
        if due {
            self.flush();
        }
    }
}

fn state_file_path(app: &AppHandle) -> Option<PathBuf> {
    app.path()
        .app_local_data_dir()
        .ok()
        .map(|dir| dir.join(STATE_FILE_NAME))
}

fn read_state(path: &Path) -> Option<WindowState> {
    let raw = fs::read_to_string(path).ok()?;
    let state: WindowState = serde_json::from_str(&raw).ok()?;
    if state.width < MIN_WIDTH || state.height < MIN_HEIGHT {
        return None;
    }
    Some(state)
}

fn write_state(path: &Path, state: &WindowState) -> std::io::Result<()> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    let serialized = serde_json::to_string_pretty(state)
        .map_err(|err| std::io::Error::new(std::io::ErrorKind::Other, err))?;
    fs::write(path, serialized)
}

fn is_position_visible(state: &WindowState, monitors: &[MonitorRect]) -> bool {
    if monitors.is_empty() {
        return true;
    }
    let win_left = state.x;
    let win_top = state.y;
    let win_right = state.x.saturating_add(state.width as i32);
    let win_bottom = state.y.saturating_add(state.height as i32);

    monitors.iter().any(|m| {
        let overlap_x = (win_right.min(m.right) - win_left.max(m.left)).max(0);
        let overlap_y = (win_bottom.min(m.bottom) - win_top.max(m.top)).max(0);
        overlap_x >= MIN_VISIBLE_OVERLAP && overlap_y >= MIN_VISIBLE_OVERLAP
    })
}

fn clamp_size_to_monitor(width: u32, height: u32, monitor: Option<MonitorRect>) -> (u32, u32) {
    let mut w = width.max(MIN_WIDTH);
    let mut h = height.max(MIN_HEIGHT);
    if let Some(m) = monitor {
        if m.width() >= MIN_WIDTH {
            w = w.min(m.width());
        }
        if m.height() >= MIN_HEIGHT {
            h = h.min(m.height());
        }
    }
    (w, h)
}

fn capture_window_state(
    window: &WebviewWindow,
    previous: Option<&WindowState>,
) -> Option<WindowState> {
    if window.is_minimized().unwrap_or(false) {
        return None;
    }
    let maximized = window.is_maximized().unwrap_or(false);
    if maximized {
        // Keep the last non-maximized geometry so unmaximizing restores the user's chosen size.
        if let Some(prev) = previous {
            return Some(WindowState {
                maximized: true,
                ..prev.clone()
            });
        }
    }

    let size = window.inner_size().ok()?;
    let pos = window.outer_position().ok()?;
    if size.width < MIN_WIDTH || size.height < MIN_HEIGHT {
        return None;
    }

    Some(WindowState {
        width: size.width,
        height: size.height,
        x: pos.x,
        y: pos.y,
        maximized,
    })
}

/// Restores the main window's saved size, position, and maximized state, then shows it
/// and hooks resize/move/close events to keep the saved state up to date.
pub fn setup_window_state(app: &AppHandle) {
    let Some(window) = app.get_webview_window("main") else {
        return;
    };
    let Some(path) = state_file_path(app) else {
        let _ = window.show();
        return;
    };

    let restored = read_state(&path);
    if let Some(state) = &restored {
        let monitors: Vec<MonitorRect> = window
            .available_monitors()
            .unwrap_or_default()
            .into_iter()
            .map(|m| {
                let p = m.position();
                let s = m.size();
                MonitorRect {
                    left: p.x,
                    top: p.y,
                    right: p.x + s.width as i32,
                    bottom: p.y + s.height as i32,
                }
            })
            .collect();

        let primary = window.primary_monitor().ok().flatten().map(|m| {
            let p = m.position();
            let s = m.size();
            MonitorRect {
                left: p.x,
                top: p.y,
                right: p.x + s.width as i32,
                bottom: p.y + s.height as i32,
            }
        });

        let (w, h) = clamp_size_to_monitor(state.width, state.height, primary);
        let _ = window.set_size(PhysicalSize::new(w, h));

        if is_position_visible(state, &monitors) {
            let _ = window.set_position(PhysicalPosition::new(state.x, state.y));
        } else {
            let _ = window.center();
        }

        if state.maximized {
            let _ = window.maximize();
        }
    }

    let _ = window.show();

    let tracker = Arc::new(Mutex::new(Tracker {
        path,
        current: restored,
        last_written: None,
    }));

    let tracked_window = window.clone();
    window.on_window_event(move |event| match event {
        WindowEvent::Resized(_) | WindowEvent::Moved(_) => {
            if let Ok(mut guard) = tracker.lock() {
                if let Some(next) = capture_window_state(&tracked_window, guard.current.as_ref()) {
                    if guard.current.as_ref() != Some(&next) {
                        guard.current = Some(next);
                        guard.flush_if_due();
                    }
                }
            }
        }
        WindowEvent::CloseRequested { .. } | WindowEvent::Destroyed => {
            if let Ok(mut guard) = tracker.lock() {
                if let Some(next) = capture_window_state(&tracked_window, guard.current.as_ref()) {
                    guard.current = Some(next);
                }
                guard.flush();
            }
        }
        _ => {}
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn visibility_check_rejects_disconnected_monitor_positions() {
        let primary = vec![MonitorRect {
            left: 0,
            top: 0,
            right: 1920,
            bottom: 1080,
        }];
        let on_screen = WindowState {
            width: 1280,
            height: 800,
            x: 100,
            y: 100,
            maximized: false,
        };
        let off_screen = WindowState {
            width: 1280,
            height: 800,
            x: 2500,
            y: 100,
            maximized: false,
        };
        assert!(is_position_visible(&on_screen, &primary));
        assert!(!is_position_visible(&off_screen, &primary));
    }

    #[test]
    fn size_clamping_respects_minimum_and_monitor_bounds() {
        let monitor = Some(MonitorRect {
            left: 0,
            top: 0,
            right: 1366,
            bottom: 768,
        });
        assert_eq!(clamp_size_to_monitor(300, 200, monitor), (MIN_WIDTH, MIN_HEIGHT));
        assert_eq!(clamp_size_to_monitor(2560, 1440, monitor), (1366, 768));
        assert_eq!(clamp_size_to_monitor(1100, 700, monitor), (1100, 700));
    }

    #[test]
    fn round_trip_state_persistence_ignores_too_small_windows() {
        let dir = std::env::temp_dir().join(format!("biblos_win_state_{}", std::process::id()));
        let file = dir.join("window_state.json");
        let saved = WindowState {
            width: 1440,
            height: 920,
            x: 120,
            y: 80,
            maximized: true,
        };
        write_state(&file, &saved).expect("write state");
        assert_eq!(read_state(&file), Some(saved));

        let tiny = WindowState {
            width: 100,
            height: 100,
            x: 0,
            y: 0,
            maximized: false,
        };
        write_state(&file, &tiny).expect("write tiny state");
        assert_eq!(read_state(&file), None);
        let _ = fs::remove_dir_all(&dir);
    }
}
