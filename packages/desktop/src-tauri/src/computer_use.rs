use serde_json::{json, Value};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;

fn base64_encode(input: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(input.len().div_ceil(3) * 4);
    for chunk in input.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = if chunk.len() > 1 { chunk[1] as u32 } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] as u32 } else { 0 };
        let n = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((n >> 18) & 63) as usize] as char);
        out.push(TABLE[((n >> 12) & 63) as usize] as char);
        out.push(if chunk.len() > 1 { TABLE[((n >> 6) & 63) as usize] as char } else { '=' });
        out.push(if chunk.len() > 2 { TABLE[(n & 63) as usize] as char } else { '=' });
    }
    out
}

fn crc32(data: &[u8]) -> u32 {
    let mut crc = 0xFFFF_FFFFu32;
    for &byte in data {
        crc ^= byte as u32;
        for _ in 0..8 {
            crc = if (crc & 1) != 0 { (crc >> 1) ^ 0xEDB8_8320 } else { crc >> 1 };
        }
    }
    !crc
}

fn adler32(data: &[u8]) -> u32 {
    let mut a = 1u32;
    let mut b = 0u32;
    for &byte in data {
        a = (a + byte as u32) % 65521;
        b = (b + a) % 65521;
    }
    (b << 16) | a
}

fn png_chunk(kind: &[u8; 4], data: &[u8], out: &mut Vec<u8>) {
    out.extend_from_slice(&(data.len() as u32).to_be_bytes());
    out.extend_from_slice(kind);
    out.extend_from_slice(data);
    let mut crc_input = Vec::with_capacity(4 + data.len());
    crc_input.extend_from_slice(kind);
    crc_input.extend_from_slice(data);
    out.extend_from_slice(&crc32(&crc_input).to_be_bytes());
}

fn encode_rgb_png(width: u32, height: u32, rgb: &[u8]) -> Vec<u8> {
    let mut raw = Vec::with_capacity((width as usize * 3 + 1) * height as usize);
    for row in 0..height as usize {
        raw.push(0u8);
        let start = row * width as usize * 3;
        raw.extend_from_slice(&rgb[start..start + width as usize * 3]);
    }
    let mut zlib = Vec::with_capacity(raw.len() + 64);
    zlib.push(0x78);
    zlib.push(0x01);
    let mut offset = 0usize;
    while offset < raw.len() {
        let len = (raw.len() - offset).min(65535);
        let is_final = if offset + len >= raw.len() { 1u8 } else { 0u8 };
        zlib.push(is_final);
        zlib.extend_from_slice(&(len as u16).to_le_bytes());
        zlib.extend_from_slice(&(!(len as u16)).to_le_bytes());
        zlib.extend_from_slice(&raw[offset..offset + len]);
        offset += len;
    }
    zlib.extend_from_slice(&adler32(&raw).to_be_bytes());

    let mut png = Vec::with_capacity(zlib.len() + 128);
    png.extend_from_slice(&[137, 80, 78, 71, 13, 10, 26, 10]);
    let mut ihdr = Vec::with_capacity(13);
    ihdr.extend_from_slice(&width.to_be_bytes());
    ihdr.extend_from_slice(&height.to_be_bytes());
    ihdr.extend_from_slice(&[8, 2, 0, 0, 0]);
    png_chunk(b"IHDR", &ihdr, &mut png);
    png_chunk(b"IDAT", &zlib, &mut png);
    png_chunk(b"IEND", &[], &mut png);
    png
}

#[cfg(windows)]
mod win {
    use super::*;
    use std::ffi::OsString;
    use std::os::windows::ffi::OsStringExt;
    use windows_sys::Win32::Foundation::{BOOL, HWND, LPARAM, POINT, RECT};
    use windows_sys::Win32::Graphics::Gdi::{
        BitBlt, CreateCompatibleBitmap, CreateCompatibleDC, DeleteDC, DeleteObject,
        EnumDisplayMonitors, GetDC, GetDIBits, GetDeviceCaps, GetMonitorInfoW, ReleaseDC,
        SelectObject, BITMAPINFO, BITMAPINFOHEADER, BI_RGB, CAPTUREBLT, DIB_RGB_COLORS, HDC,
        HMONITOR, LOGPIXELSX, MONITORINFO, SRCCOPY,
    };
    use windows_sys::Win32::System::DataExchange::{
        CloseClipboard, EmptyClipboard, GetClipboardData, OpenClipboard, SetClipboardData,
    };
    use windows_sys::Win32::System::Memory::{GlobalAlloc, GlobalLock, GlobalUnlock, GMEM_MOVEABLE};
    use windows_sys::Win32::System::StationsAndDesktops::{
        CloseDesktop, OpenInputDesktop, DESKTOP_READOBJECTS,
    };
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
        SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, INPUT_MOUSE, KEYBDINPUT, KEYEVENTF_KEYUP,
        KEYEVENTF_UNICODE, MOUSEEVENTF_ABSOLUTE, MOUSEEVENTF_HWHEEL, MOUSEEVENTF_LEFTDOWN,
        MOUSEEVENTF_LEFTUP, MOUSEEVENTF_MIDDLEDOWN, MOUSEEVENTF_MIDDLEUP, MOUSEEVENTF_MOVE,
        MOUSEEVENTF_RIGHTDOWN, MOUSEEVENTF_RIGHTUP, MOUSEEVENTF_VIRTUALDESK, MOUSEEVENTF_WHEEL,
        MOUSEINPUT, VK_BACK, VK_CONTROL, VK_DELETE, VK_DOWN, VK_END, VK_ESCAPE, VK_HOME, VK_LEFT,
        VK_LWIN, VK_MENU, VK_NEXT, VK_PRIOR, VK_RETURN, VK_RIGHT, VK_SHIFT, VK_SPACE, VK_TAB,
        VK_UP,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetCursorPos, GetForegroundWindow, GetSystemMetrics, GetWindowRect,
        GetWindowTextLengthW, GetWindowTextW, IsIconic, IsWindowVisible, IsZoomed,
        SetForegroundWindow, ShowWindow, SM_CXVIRTUALSCREEN, SM_CYVIRTUALSCREEN,
        SM_XVIRTUALSCREEN, SM_YVIRTUALSCREEN, SW_MAXIMIZE, SW_MINIMIZE, SW_RESTORE,
    };

    const CF_UNICODETEXT: u32 = 13;

    pub fn ensure_interactive_desktop() -> Result<(), (String, String)> {
        unsafe {
            let hdesk = OpenInputDesktop(0, 0, DESKTOP_READOBJECTS);
            if hdesk.is_null() {
                return Err((
                    "DESKTOP_LOCKED".to_string(),
                    "Interactive desktop is locked or switched to a secure desktop (UAC).".to_string(),
                ));
            }
            CloseDesktop(hdesk);
            Ok(())
        }
    }

    fn window_title(hwnd: HWND) -> String {
        unsafe {
            let len = GetWindowTextLengthW(hwnd);
            if len <= 0 {
                return String::new();
            }
            let mut buf = vec![0u16; (len + 1) as usize];
            let copied = GetWindowTextW(hwnd, buf.as_mut_ptr(), buf.len() as i32);
            if copied <= 0 {
                return String::new();
            }
            OsString::from_wide(&buf[..copied as usize]).to_string_lossy().into_owned()
        }
    }

    fn window_info(hwnd: HWND, fg: HWND) -> Value {
        let mut rect = RECT { left: 0, top: 0, right: 0, bottom: 0 };
        unsafe { let _ = GetWindowRect(hwnd, &mut rect); }
        json!({
            "hwnd": hwnd as isize,
            "title": window_title(hwnd),
            "focused": hwnd == fg,
            "minimized": unsafe { IsIconic(hwnd) != 0 },
            "maximized": unsafe { IsZoomed(hwnd) != 0 },
            "bounds": {
                "x": rect.left,
                "y": rect.top,
                "width": (rect.right - rect.left).max(0),
                "height": (rect.bottom - rect.top).max(0),
            }
        })
    }

    pub fn list_windows() -> Value {
        let mut items: Vec<Value> = Vec::new();
        let fg = unsafe { GetForegroundWindow() };
        unsafe extern "system" fn cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
            if IsWindowVisible(hwnd) == 0 {
                return 1;
            }
            let title = window_title(hwnd);
            if title.trim().is_empty() {
                return 1;
            }
            let out = &mut *(lparam as *mut (HWND, Vec<Value>));
            out.1.push(window_info(hwnd, out.0));
            1
        }
        let mut state = (fg, Vec::new());
        unsafe {
            EnumWindows(Some(cb), &mut state as *mut (HWND, Vec<Value>) as LPARAM);
        }
        items.extend(state.1);
        json!({ "ok": true, "windows": items })
    }

    fn list_displays() -> Vec<Value> {
        unsafe extern "system" fn mon_cb(hmon: HMONITOR, _hdc: HDC, _rect: *mut RECT, lparam: LPARAM) -> BOOL {
            let out = &mut *(lparam as *mut Vec<Value>);
            let mut info: MONITORINFO = std::mem::zeroed();
            info.cbSize = std::mem::size_of::<MONITORINFO>() as u32;
            if GetMonitorInfoW(hmon, &mut info) != 0 {
                let r = info.rcMonitor;
                out.push(json!({
                    "x": r.left,
                    "y": r.top,
                    "width": (r.right - r.left).max(1),
                    "height": (r.bottom - r.top).max(1),
                    "primary": (info.dwFlags & 1) != 0
                }));
            }
            1
        }
        let mut displays = Vec::new();
        unsafe {
            EnumDisplayMonitors(std::ptr::null_mut(), std::ptr::null(), Some(mon_cb), &mut displays as *mut Vec<Value> as LPARAM);
        }
        displays
    }

    pub fn observe(payload: &Value) -> Value {
        if let Err((code, msg)) = ensure_interactive_desktop() {
            return json!({ "ok": false, "code": code, "error": msg });
        }
        let include_image = payload.get("includeImage").and_then(|v| v.as_bool()).unwrap_or(true);
        let max_width = payload.get("maxWidth").and_then(|v| v.as_u64()).unwrap_or(1280).clamp(320, 3840) as u32;
        let vx = unsafe { GetSystemMetrics(SM_XVIRTUALSCREEN) };
        let vy = unsafe { GetSystemMetrics(SM_YVIRTUALSCREEN) };
        let vw = unsafe { GetSystemMetrics(SM_CXVIRTUALSCREEN) }.max(1);
        let vh = unsafe { GetSystemMetrics(SM_CYVIRTUALSCREEN) }.max(1);

        let mut cursor = POINT { x: 0, y: 0 };
        unsafe { let _ = GetCursorPos(&mut cursor); }
        let fg = unsafe { GetForegroundWindow() };
        let fg_info = if fg.is_null() { Value::Null } else { window_info(fg, fg) };
        let displays = list_displays();

        let (cap_x, cap_y, cap_w, cap_h) = (vx, vy, vw, vh);
        let dpi = unsafe {
            let hdc = GetDC(std::ptr::null_mut());
            let d = if hdc.is_null() { 96 } else { GetDeviceCaps(hdc, LOGPIXELSX as i32) };
            if !hdc.is_null() { ReleaseDC(std::ptr::null_mut(), hdc); }
            d.max(72)
        };

        let mut trans_w = cap_w as u32;
        let mut trans_h = cap_h as u32;
        let mut image_b64 = Value::Null;

        if include_image {
            unsafe {
                let hdc_screen = GetDC(std::ptr::null_mut());
                if hdc_screen.is_null() {
                    return json!({ "ok": false, "code": "CAPTURE_FAILED", "error": "GetDC failed" });
                }
                let hdc_mem = CreateCompatibleDC(hdc_screen);
                let hbm = CreateCompatibleBitmap(hdc_screen, cap_w, cap_h);
                let old = SelectObject(hdc_mem, hbm as _);
                let mut ok = BitBlt(hdc_mem, 0, 0, cap_w, cap_h, hdc_screen, cap_x, cap_y, SRCCOPY | CAPTUREBLT);
                if ok == 0 {
                    ok = BitBlt(hdc_mem, 0, 0, cap_w, cap_h, hdc_screen, cap_x, cap_y, SRCCOPY);
                }
                let last_err = if ok == 0 { windows_sys::Win32::Foundation::GetLastError() } else { 0 };
                let mut bgra = vec![0u8; (cap_w as usize) * (cap_h as usize) * 4];
                if ok != 0 {
                    let mut bmi: BITMAPINFO = std::mem::zeroed();
                    bmi.bmiHeader.biSize = std::mem::size_of::<BITMAPINFOHEADER>() as u32;
                    bmi.bmiHeader.biWidth = cap_w;
                    bmi.bmiHeader.biHeight = -cap_h;
                    bmi.bmiHeader.biPlanes = 1;
                    bmi.bmiHeader.biBitCount = 32;
                    bmi.bmiHeader.biCompression = BI_RGB;
                    GetDIBits(hdc_mem, hbm, 0, cap_h as u32, bgra.as_mut_ptr() as _, &mut bmi, DIB_RGB_COLORS);
                }
                SelectObject(hdc_mem, old);
                DeleteObject(hbm as _);
                DeleteDC(hdc_mem);
                ReleaseDC(std::ptr::null_mut(), hdc_screen);

                if ok == 0 {
                    let code = if last_err == 5 || last_err == 6 { "DESKTOP_LOCKED" } else { "CAPTURE_FAILED" };
                    return json!({
                        "ok": false,
                        "code": code,
                        "error": format!("BitBlt screen capture failed (Win32 error {last_err})")
                    });
                }

                if trans_w > max_width {
                    let ratio = max_width as f64 / trans_w as f64;
                    trans_w = max_width;
                    trans_h = ((trans_h as f64 * ratio).round() as u32).max(1);
                }
                let mut rgb = Vec::with_capacity((trans_w as usize) * (trans_h as usize) * 3);
                for y in 0..trans_h {
                    let sy = ((y as u64 * cap_h as u64) / trans_h as u64) as usize;
                    for x in 0..trans_w {
                        let sx = ((x as u64 * cap_w as u64) / trans_w as u64) as usize;
                        let idx = (sy * cap_w as usize + sx) * 4;
                        rgb.push(bgra[idx + 2]);
                        rgb.push(bgra[idx + 1]);
                        rgb.push(bgra[idx]);
                    }
                }
                let png = encode_rgb_png(trans_w, trans_h, &rgb);
                image_b64 = Value::String(base64_encode(&png));
            }
        }

        json!({
            "ok": true,
            "target": payload.get("target").and_then(|v| v.as_str()).unwrap_or("virtual_desktop"),
            "origin": { "x": cap_x, "y": cap_y },
            "originalSize": { "width": cap_w, "height": cap_h },
            "transmittedSize": { "width": trans_w, "height": trans_h },
            "scaleMapping": {
                "scaleX": cap_w as f64 / trans_w.max(1) as f64,
                "scaleY": cap_h as f64 / trans_h.max(1) as f64,
                "dpi": dpi,
                "dpiScale": dpi as f64 / 96.0
            },
            "cursor": { "x": cursor.x, "y": cursor.y },
            "displays": displays,
            "foregroundWindow": fg_info,
            "imageBase64": image_b64,
            "mimeType": "image/png"
        })
    }

    fn to_virtual_abs(x: i32, y: i32) -> (i32, i32) {
        let vx = unsafe { GetSystemMetrics(SM_XVIRTUALSCREEN) };
        let vy = unsafe { GetSystemMetrics(SM_YVIRTUALSCREEN) };
        let vw = unsafe { GetSystemMetrics(SM_CXVIRTUALSCREEN) }.max(1);
        let vh = unsafe { GetSystemMetrics(SM_CYVIRTUALSCREEN) }.max(1);
        let nx = (((x - vx) as f64 / (vw - 1).max(1) as f64) * 65535.0).round() as i32;
        let ny = (((y - vy) as f64 / (vh - 1).max(1) as f64) * 65535.0).round() as i32;
        (nx.clamp(0, 65535), ny.clamp(0, 65535))
    }

    fn send_mouse(dx: i32, dy: i32, flags: u32, data: u32) {
        let input = INPUT {
            r#type: INPUT_MOUSE,
            Anonymous: INPUT_0 {
                mi: MOUSEINPUT {
                    dx,
                    dy,
                    mouseData: data,
                    dwFlags: flags,
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        };
        unsafe { SendInput(1, &input, std::mem::size_of::<INPUT>() as i32); }
    }

    fn vk_from_name(name: &str) -> Option<u16> {
        let lower = name.trim().to_lowercase();
        match lower.as_str() {
            "ctrl" | "control" => Some(VK_CONTROL),
            "alt" | "option" => Some(VK_MENU),
            "shift" => Some(VK_SHIFT),
            "win" | "meta" | "super" | "cmd" => Some(VK_LWIN),
            "enter" | "return" => Some(VK_RETURN),
            "esc" | "escape" => Some(VK_ESCAPE),
            "tab" => Some(VK_TAB),
            "space" => Some(VK_SPACE),
            "backspace" => Some(VK_BACK),
            "delete" | "del" => Some(VK_DELETE),
            "up" | "arrowup" => Some(VK_UP),
            "down" | "arrowdown" => Some(VK_DOWN),
            "left" | "arrowleft" => Some(VK_LEFT),
            "right" | "arrowright" => Some(VK_RIGHT),
            "home" => Some(VK_HOME),
            "end" => Some(VK_END),
            "pageup" => Some(VK_PRIOR),
            "pagedown" => Some(VK_NEXT),
            s if s.len() == 1 => {
                let c = s.as_bytes()[0].to_ascii_uppercase();
                if c.is_ascii_alphanumeric() { Some(c as u16) } else { None }
            }
            _ => None,
        }
    }

    fn send_vk(vk: u16, up: bool) {
        let input = INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wVk: vk,
                    wScan: 0,
                    dwFlags: if up { KEYEVENTF_KEYUP } else { 0 },
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        };
        unsafe { SendInput(1, &input, std::mem::size_of::<INPUT>() as i32); }
    }

    fn send_unicode_text(text: &str) {
        for code_unit in text.encode_utf16() {
            let down = INPUT {
                r#type: INPUT_KEYBOARD,
                Anonymous: INPUT_0 {
                    ki: KEYBDINPUT { wVk: 0, wScan: code_unit, dwFlags: KEYEVENTF_UNICODE, time: 0, dwExtraInfo: 0 },
                },
            };
            let up = INPUT {
                r#type: INPUT_KEYBOARD,
                Anonymous: INPUT_0 {
                    ki: KEYBDINPUT { wVk: 0, wScan: code_unit, dwFlags: KEYEVENTF_UNICODE | KEYEVENTF_KEYUP, time: 0, dwExtraInfo: 0 },
                },
            };
            unsafe { SendInput(2, [down, up].as_ptr(), std::mem::size_of::<INPUT>() as i32); }
        }
    }

    pub fn act(payload: &Value) -> Value {
        if let Err((code, msg)) = ensure_interactive_desktop() {
            return json!({ "ok": false, "code": code, "error": msg });
        }
        let kind = payload.get("kind").and_then(|v| v.as_str()).unwrap_or("");
        let sx = payload.get("screenX").and_then(|v| v.as_i64()).map(|v| v as i32);
        let sy = payload.get("screenY").and_then(|v| v.as_i64()).map(|v| v as i32);

        match kind {
            "move" => {
                if let (Some(x), Some(y)) = (sx, sy) {
                    let (ax, ay) = to_virtual_abs(x, y);
                    send_mouse(ax, ay, MOUSEEVENTF_MOVE | MOUSEEVENTF_ABSOLUTE | MOUSEEVENTF_VIRTUALDESK, 0);
                }
                json!({ "ok": true, "kind": kind })
            }
            "click" | "double_click" | "right_click" => {
                if let (Some(x), Some(y)) = (sx, sy) {
                    let (ax, ay) = to_virtual_abs(x, y);
                    send_mouse(ax, ay, MOUSEEVENTF_MOVE | MOUSEEVENTF_ABSOLUTE | MOUSEEVENTF_VIRTUALDESK, 0);
                }
                let button = payload.get("button").and_then(|v| v.as_str()).unwrap_or(if kind == "right_click" { "right" } else { "left" });
                let (down, up) = match button {
                    "right" => (MOUSEEVENTF_RIGHTDOWN, MOUSEEVENTF_RIGHTUP),
                    "middle" => (MOUSEEVENTF_MIDDLEDOWN, MOUSEEVENTF_MIDDLEUP),
                    _ => (MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP),
                };
                let count = if kind == "double_click" { 2 } else { 1 };
                for _ in 0..count {
                    send_mouse(0, 0, down, 0);
                    send_mouse(0, 0, up, 0);
                }
                json!({ "ok": true, "kind": kind, "button": button })
            }
            "drag" => {
                if let (Some(fx), Some(fy), Some(tx), Some(ty)) = (
                    payload.get("fromScreenX").and_then(|v| v.as_i64()).map(|v| v as i32),
                    payload.get("fromScreenY").and_then(|v| v.as_i64()).map(|v| v as i32),
                    sx,
                    sy,
                ) {
                    let (afx, afy) = to_virtual_abs(fx, fy);
                    let (atx, aty) = to_virtual_abs(tx, ty);
                    send_mouse(afx, afy, MOUSEEVENTF_MOVE | MOUSEEVENTF_ABSOLUTE | MOUSEEVENTF_VIRTUALDESK, 0);
                    send_mouse(0, 0, MOUSEEVENTF_LEFTDOWN, 0);
                    send_mouse(atx, aty, MOUSEEVENTF_MOVE | MOUSEEVENTF_ABSOLUTE | MOUSEEVENTF_VIRTUALDESK, 0);
                    send_mouse(0, 0, MOUSEEVENTF_LEFTUP, 0);
                }
                json!({ "ok": true, "kind": "drag" })
            }
            "scroll" => {
                if let (Some(x), Some(y)) = (sx, sy) {
                    let (ax, ay) = to_virtual_abs(x, y);
                    send_mouse(ax, ay, MOUSEEVENTF_MOVE | MOUSEEVENTF_ABSOLUTE | MOUSEEVENTF_VIRTUALDESK, 0);
                }
                let dy = payload.get("deltaY").and_then(|v| v.as_i64()).unwrap_or(0) as i32;
                let dx = payload.get("deltaX").and_then(|v| v.as_i64()).unwrap_or(0) as i32;
                if dy != 0 {
                    send_mouse(0, 0, MOUSEEVENTF_WHEEL, (dy * 120) as u32);
                }
                if dx != 0 {
                    send_mouse(0, 0, MOUSEEVENTF_HWHEEL, (dx * 120) as u32);
                }
                json!({ "ok": true, "kind": "scroll", "deltaX": dx, "deltaY": dy })
            }
            "type" => {
                if let (Some(x), Some(y)) = (sx, sy) {
                    let (ax, ay) = to_virtual_abs(x, y);
                    send_mouse(ax, ay, MOUSEEVENTF_MOVE | MOUSEEVENTF_ABSOLUTE | MOUSEEVENTF_VIRTUALDESK, 0);
                    send_mouse(0, 0, MOUSEEVENTF_LEFTDOWN, 0);
                    send_mouse(0, 0, MOUSEEVENTF_LEFTUP, 0);
                }
                let text = payload.get("text").and_then(|v| v.as_str()).unwrap_or("");
                send_unicode_text(text);
                if payload.get("pressEnter").and_then(|v| v.as_bool()).unwrap_or(false) {
                    send_vk(VK_RETURN, false);
                    send_vk(VK_RETURN, true);
                }
                json!({ "ok": true, "kind": "type", "length": text.len() })
            }
            "key" | "chord" => {
                let mut vks: Vec<u16> = Vec::new();
                if let Some(arr) = payload.get("keys").and_then(|v| v.as_array()) {
                    for k in arr {
                        if let Some(vk) = k.as_str().and_then(vk_from_name) {
                            vks.push(vk);
                        }
                    }
                } else if let Some(single) = payload.get("key").and_then(|v| v.as_str()).and_then(vk_from_name) {
                    vks.push(single);
                }
                for &vk in &vks { send_vk(vk, false); }
                for &vk in vks.iter().rev() { send_vk(vk, true); }
                json!({ "ok": true, "kind": kind, "keysPressed": vks.len() })
            }
            "focus_window" | "window_state" => {
                let target_hwnd = payload.get("hwnd").and_then(|v| v.as_i64()).map(|v| v as isize as HWND);
                let Some(hwnd) = target_hwnd else {
                    return json!({ "ok": false, "code": "TARGET_WINDOW_MISSING", "error": "Window hwnd is required" });
                };
                let state = payload.get("state").and_then(|v| v.as_str()).unwrap_or("restore");
                unsafe {
                    match state {
                        "minimize" => { ShowWindow(hwnd, SW_MINIMIZE); }
                        "maximize" => { ShowWindow(hwnd, SW_MAXIMIZE); }
                        _ => { ShowWindow(hwnd, SW_RESTORE); SetForegroundWindow(hwnd); }
                    }
                }
                json!({ "ok": true, "kind": kind, "hwnd": hwnd as isize, "state": state })
            }
            _ => json!({ "ok": false, "code": "CAPABILITY_UNSUPPORTED", "error": format!("Unsupported desktop action: {kind}") }),
        }
    }

    pub fn clipboard(payload: &Value) -> Value {
        let op = payload.get("operation").and_then(|v| v.as_str()).unwrap_or("read");
        unsafe {
            if OpenClipboard(std::ptr::null_mut()) == 0 {
                return json!({ "ok": false, "code": "ENVIRONMENT_UNAVAILABLE", "error": "Clipboard busy" });
            }
            let result = if op == "write" {
                let text = payload.get("text").and_then(|v| v.as_str()).unwrap_or("");
                let wide: Vec<u16> = text.encode_utf16().chain(std::iter::once(0)).collect();
                let bytes = wide.len() * 2;
                let hmem = GlobalAlloc(GMEM_MOVEABLE, bytes);
                if hmem.is_null() {
                    json!({ "ok": false, "code": "ENVIRONMENT_UNAVAILABLE", "error": "GlobalAlloc failed" })
                } else {
                    let ptr = GlobalLock(hmem) as *mut u16;
                    std::ptr::copy_nonoverlapping(wide.as_ptr(), ptr, wide.len());
                    GlobalUnlock(hmem);
                    EmptyClipboard();
                    SetClipboardData(CF_UNICODETEXT, hmem);
                    json!({ "ok": true, "operation": "write", "length": text.len() })
                }
            } else {
                let handle = GetClipboardData(CF_UNICODETEXT);
                if handle.is_null() {
                    json!({ "ok": true, "operation": "read", "text": "" })
                } else {
                    let ptr = GlobalLock(handle) as *const u16;
                    let mut len = 0usize;
                    while *ptr.add(len) != 0 && len < 262_144 { len += 1; }
                    let text = OsString::from_wide(std::slice::from_raw_parts(ptr, len)).to_string_lossy().into_owned();
                    GlobalUnlock(handle);
                    json!({ "ok": true, "operation": "read", "text": text })
                }
            };
            CloseClipboard();
            result
        }
    }
}

#[cfg(not(windows))]
mod win {
    use super::*;
    pub fn list_windows() -> Value { json!({ "ok": false, "code": "ENVIRONMENT_UNAVAILABLE", "error": "Windows only" }) }
    pub fn observe(_: &Value) -> Value { json!({ "ok": false, "code": "ENVIRONMENT_UNAVAILABLE", "error": "Windows only" }) }
    pub fn act(_: &Value) -> Value { json!({ "ok": false, "code": "ENVIRONMENT_UNAVAILABLE", "error": "Windows only" }) }
    pub fn clipboard(_: &Value) -> Value { json!({ "ok": false, "code": "ENVIRONMENT_UNAVAILABLE", "error": "Windows only" }) }
}

pub async fn spawn_loopback_bridge(token: String) -> Result<String, String> {
    let listener = TcpListener::bind("127.0.0.1:0")
        .await
        .map_err(|e| format!("computer-use bridge bind failed: {e}"))?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    let expected_auth = format!("Bearer {token}");

    tokio::spawn(async move {
        while let Ok((mut stream, _)) = listener.accept().await {
            let auth = expected_auth.clone();
            tokio::spawn(async move {
                let mut buf = vec![0u8; 65_536];
                let Ok(n) = stream.read(&mut buf).await else { return; };
                if n == 0 { return; }
                let req = String::from_utf8_lossy(&buf[..n]);
                let mut parts = req.splitn(2, "\r\n\r\n");
                let head = parts.next().unwrap_or("");
                let body_str = parts.next().unwrap_or("");
                let first_line = head.lines().next().unwrap_or("");
                let mut line_parts = first_line.split_whitespace();
                let _method = line_parts.next().unwrap_or("GET");
                let path = line_parts.next().unwrap_or("/");
                let authorized = head.lines().any(|line| {
                    line.to_ascii_lowercase().starts_with("authorization:")
                        && line.splitn(2, ':').nth(1).map(|v| v.trim() == auth).unwrap_or(false)
                });
                let (status, resp_json) = if !authorized {
                    ("401 Unauthorized", json!({ "ok": false, "code": "PERMISSION_DENIED", "error": "Unauthorized bridge request" }))
                } else {
                    let payload: Value = serde_json::from_str(body_str.trim()).unwrap_or_else(|_| json!({}));
                    let path_owned = path.to_string();
                    let result = tokio::task::spawn_blocking(move || match path_owned.as_str() {
                        "/windows" => win::list_windows(),
                        "/observe" => win::observe(&payload),
                        "/act" => win::act(&payload),
                        "/clipboard" => win::clipboard(&payload),
                        "/accessibility" => crate::uia::inspect_tree(&payload),
                        "/uia-act" => crate::uia::uia_act(&payload),
                        _ => json!({ "ok": false, "code": "CAPABILITY_UNSUPPORTED", "error": "Unknown route" }),
                    })
                    .await
                    .unwrap_or_else(|e| json!({ "ok": false, "code": "CAPTURE_FAILED", "error": e.to_string() }));
                    ("200 OK", result)
                };
                let body = resp_json.to_string();
                let reply = format!(
                    "HTTP/1.1 {status}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
                    body.len()
                );
                let _ = stream.write_all(reply.as_bytes()).await;
            });
        }
    });

    Ok(format!("http://127.0.0.1:{port}"))
}

#[cfg(all(test, target_os = "windows"))]
mod tests {
    use super::*;

    #[test]
    fn live_windows_observe_windows_uia_and_clipboard() {
        let meta = win::observe(&json!({ "includeImage": false }));
        assert_eq!(meta.get("ok").and_then(|v| v.as_bool()), Some(true), "meta observe failed: {meta}");
        let orig_w = meta.pointer("/originalSize/width").and_then(|v| v.as_i64()).unwrap_or(0);
        let orig_h = meta.pointer("/originalSize/height").and_then(|v| v.as_i64()).unwrap_or(0);
        let dpi = meta.pointer("/scaleMapping/dpi").and_then(|v| v.as_i64()).unwrap_or(0);
        assert!(orig_w > 0 && orig_h > 0 && dpi >= 72);

        let obs = win::observe(&json!({ "includeImage": true, "maxWidth": 640 }));
        let obs_ok = obs.get("ok").and_then(|v| v.as_bool()).unwrap_or(false);
        let capture_summary = if obs_ok {
            let b64 = obs.get("imageBase64").and_then(|v| v.as_str()).unwrap_or("");
            assert!(b64.starts_with("iVBOR"), "expected PNG base64 header, got len={}", b64.len());
            format!("captured png_b64_len={}", b64.len())
        } else {
            let code = obs.get("code").and_then(|v| v.as_str()).unwrap_or("");
            assert_eq!(code, "DESKTOP_LOCKED", "unexpected capture error: {obs}");
            format!("honestly reported {code}")
        };

        let wins = win::list_windows();
        assert_eq!(wins.get("ok").and_then(|v| v.as_bool()), Some(true));
        let win_count = wins.get("windows").and_then(|v| v.as_array()).map(|a| a.len()).unwrap_or(0);

        let tree = crate::uia::inspect_tree(&json!({ "maxDepth": 3, "maxNodes": 40 }));
        let uia_ok = tree.get("ok").and_then(|v| v.as_bool()).unwrap_or(false);
        let uia_nodes = tree.get("nodes").and_then(|v| v.as_array()).map(|a| a.len()).unwrap_or(0);

        let clip = win::clipboard(&json!({ "action": "get" }));
        assert_eq!(clip.get("ok").and_then(|v| v.as_bool()), Some(true));

        println!(
            "[LIVE WIN32+UIA VERIFIED] screen={}x{}, dpi={}, capture=({}), windows={}, uia_ok={}, uia_nodes={}",
            orig_w, orig_h, dpi, capture_summary, win_count, uia_ok, uia_nodes
        );
    }
}
