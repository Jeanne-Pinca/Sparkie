use serde::Serialize;

#[derive(Serialize)]
struct CursorSample {
    hex: String,
    mouse_down: bool,
    escape_down: bool,
}

#[cfg(target_os = "windows")]
mod win_eyedropper {
    #[repr(C)]
    struct Point {
        x: i32,
        y: i32,
    }

    #[link(name = "user32")]
    extern "system" {
        fn GetCursorPos(lp_point: *mut Point) -> i32;
        fn GetDC(hwnd: isize) -> isize;
        fn ReleaseDC(hwnd: isize, hdc: isize) -> i32;
        fn GetAsyncKeyState(vkey: i32) -> i16;
    }

    #[link(name = "gdi32")]
    extern "system" {
        fn GetPixel(hdc: isize, x: i32, y: i32) -> u32;
    }

    pub fn sample() -> Result<super::CursorSample, String> {
        unsafe {
            let mut pt = Point { x: 0, y: 0 };
            if GetCursorPos(&mut pt) == 0 {
                return Err("Failed to read cursor position".into());
            }
            let hdc = GetDC(0);
            if hdc == 0 {
                return Err("Failed to acquire screen DC".into());
            }
            let color = GetPixel(hdc, pt.x, pt.y);
            ReleaseDC(0, hdc);

            let r = color & 0xFF;
            let g = (color >> 8) & 0xFF;
            let b = (color >> 16) & 0xFF;

            // VK_LBUTTON = 0x01, VK_ESCAPE = 0x1B
            let mouse_down = (GetAsyncKeyState(0x01) as u16 & 0x8000) != 0;
            let escape_down = (GetAsyncKeyState(0x1B) as u16 & 0x8000) != 0;

            Ok(super::CursorSample {
                hex: format!("#{:02X}{:02X}{:02X}", r, g, b),
                mouse_down,
                escape_down,
            })
        }
    }
}

#[tauri::command]
fn sample_screen_cursor() -> Result<CursorSample, String> {
    #[cfg(target_os = "windows")]
    {
        win_eyedropper::sample()
    }
    #[cfg(not(target_os = "windows"))]
    {
        Err("Native screen eyedropper is currently implemented for Windows".into())
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![sample_screen_cursor])
        .run(tauri::generate_context!())
        .expect("error while running Sparkie");
}
