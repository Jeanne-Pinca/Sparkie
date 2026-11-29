#[cfg(target_os = "windows")]
mod win_eyedropper {
    use std::cell::RefCell;

    const SRCCOPY: u32 = 0x00CC0020;
    const SM_CXSCREEN: i32 = 0;
    const SM_CYSCREEN: i32 = 1;
    const WS_POPUP: u32 = 0x8000_0000;
    const WS_VISIBLE: u32 = 0x1000_0000;
    const WS_EX_TOPMOST: u32 = 0x0000_0008;
    const WS_EX_TOOLWINDOW: u32 = 0x0000_0080;

    const WM_DESTROY: u32 = 0x0002;
    const WM_PAINT: u32 = 0x000F;
    const WM_ERASEBKGND: u32 = 0x0014;
    const WM_SETCURSOR: u32 = 0x0020;
    const WM_KEYDOWN: u32 = 0x0100;
    const WM_KEYUP: u32 = 0x0101;
    const WM_SYSKEYDOWN: u32 = 0x0104;
    const WM_SYSKEYUP: u32 = 0x0105;
    const WM_MOUSEMOVE: u32 = 0x0200;
    const WM_LBUTTONDOWN: u32 = 0x0201;
    const WM_RBUTTONDOWN: u32 = 0x0204;
    const WM_POINTERDOWN: u32 = 0x0246;
    const WM_TIMER: u32 = 0x0113;

    const VK_ESCAPE: usize = 0x1B;
    const VK_TAB: usize = 0x09;
    const VK_MENU: usize = 0x12; // Alt key
    const IDC_CROSS: isize = 32515;

    #[repr(C)]
    #[derive(Clone, Copy)]
    struct Point {
        x: i32,
        y: i32,
    }

    #[repr(C)]
    struct Rect {
        left: i32,
        top: i32,
        right: i32,
        bottom: i32,
    }

    #[repr(C)]
    struct PaintStruct {
        hdc: isize,
        f_erase: i32,
        rc_paint: Rect,
        f_restore: i32,
        f_inc_update: i32,
        rgb_reserved: [u8; 32],
    }

    #[repr(C)]
    struct Msg {
        hwnd: isize,
        message: u32,
        w_param: usize,
        l_param: isize,
        time: u32,
        pt: Point,
        l_private: u32,
    }

    #[repr(C)]
    struct WndClassW {
        style: u32,
        lpfn_wnd_proc: extern "system" fn(isize, u32, usize, isize) -> isize,
        cb_cls_extra: i32,
        cb_wnd_extra: i32,
        h_instance: isize,
        h_icon: isize,
        h_cursor: isize,
        hbr_background: isize,
        lpsz_menu_name: *const u16,
        lpsz_class_name: *const u16,
    }

    #[link(name = "kernel32")]
    extern "system" {
        fn GetModuleHandleW(lp_module_name: *const u16) -> isize;
    }

    #[link(name = "user32")]
    extern "system" {
        fn GetSystemMetrics(n_index: i32) -> i32;
        fn GetDC(hwnd: isize) -> isize;
        fn ReleaseDC(hwnd: isize, hdc: isize) -> i32;
        fn GetCursorPos(lp_point: *mut Point) -> i32;
        fn GetAsyncKeyState(vkey: i32) -> i16;
        fn LoadCursorW(h_instance: isize, lp_cursor_name: isize) -> isize;
        fn SetCursor(h_cursor: isize) -> isize;
        fn RegisterClassW(lp_wnd_class: *const WndClassW) -> u16;
        fn CreateWindowExW(
            dw_ex_style: u32,
            lp_class_name: *const u16,
            lp_window_name: *const u16,
            dw_style: u32,
            x: i32,
            y: i32,
            n_width: i32,
            n_height: i32,
            h_wnd_parent: isize,
            h_menu: isize,
            h_instance: isize,
            lp_param: isize,
        ) -> isize;
        fn SetForegroundWindow(hwnd: isize) -> i32;
        fn SetCapture(hwnd: isize) -> isize;
        fn ReleaseCapture() -> i32;
        fn InvalidateRect(hwnd: isize, lp_rect: *const Rect, b_erase: i32) -> i32;
        fn BeginPaint(hwnd: isize, lp_paint: *mut PaintStruct) -> isize;
        fn EndPaint(hwnd: isize, lp_paint: *const PaintStruct) -> i32;
        fn GetMessageW(lp_msg: *mut Msg, hwnd: isize, min: u32, max: u32) -> i32;
        fn TranslateMessage(lp_msg: *const Msg) -> i32;
        fn DispatchMessageW(lp_msg: *const Msg) -> isize;
        fn PostQuitMessage(n_exit_code: i32);
        fn DestroyWindow(hwnd: isize) -> i32;
        fn DefWindowProcW(hwnd: isize, msg: u32, w_param: usize, l_param: isize) -> isize;
        fn SetTimer(hwnd: isize, n_id: usize, u_elapse: u32, lp_timer_func: isize) -> usize;
        fn KillTimer(hwnd: isize, u_id: usize) -> i32;
        fn FillRect(hdc: isize, lprc: *const Rect, hbr: isize) -> i32;
        fn FrameRect(hdc: isize, lprc: *const Rect, hbr: isize) -> i32;
    }

    #[link(name = "gdi32")]
    extern "system" {
        fn CreateCompatibleDC(hdc: isize) -> isize;
        fn CreateCompatibleBitmap(hdc: isize, cx: i32, cy: i32) -> isize;
        fn SelectObject(hdc: isize, h: isize) -> isize;
        fn BitBlt(
            hdc_dest: isize,
            x: i32,
            y: i32,
            cx: i32,
            cy: i32,
            hdc_src: isize,
            x1: i32,
            y1: i32,
            rop: u32,
        ) -> i32;
        fn StretchBlt(
            hdc_dest: isize,
            x_dest: i32,
            y_dest: i32,
            w_dest: i32,
            h_dest: i32,
            hdc_src: isize,
            x_src: i32,
            y_src: i32,
            w_src: i32,
            h_src: i32,
            rop: u32,
        ) -> i32;
        fn GetPixel(hdc: isize, x: i32, y: i32) -> u32;
        fn CreateSolidBrush(color: u32) -> isize;
        fn DeleteObject(ho: isize) -> i32;
        fn DeleteDC(hdc: isize) -> i32;
    }

    struct OverlayState {
        hdc_snap: isize,
        hdc_buf: isize,
        width: i32,
        height: i32,
        cursor_x: i32,
        cursor_y: i32,
        release_alt_to_pick: bool,
        picked: Option<String>,
    }

    thread_local! {
        static STATE: RefCell<Option<OverlayState>> = const { RefCell::new(None) };
    }

    fn sample_hex(hdc_snap: isize, x: i32, y: i32, w: i32, h: i32) -> String {
        let cx = x.clamp(0, w - 1);
        let cy = y.clamp(0, h - 1);
        let c = unsafe { GetPixel(hdc_snap, cx, cy) };
        let r = c & 0xFF;
        let g = (c >> 8) & 0xFF;
        let b = (c >> 16) & 0xFF;
        format!("#{:02X}{:02X}{:02X}", r, g, b)
    }

    extern "system" fn wnd_proc(hwnd: isize, msg: u32, w_param: usize, l_param: isize) -> isize {
        match msg {
            WM_ERASEBKGND => 1, // Zero background flash!
            WM_SETCURSOR => {
                unsafe {
                    SetCursor(LoadCursorW(0, IDC_CROSS));
                }
                1
            }
            WM_PAINT => {
                unsafe {
                    let mut ps: PaintStruct = std::mem::zeroed();
                    let hdc = BeginPaint(hwnd, &mut ps);
                    STATE.with(|cell| {
                        if let Some(st) = cell.borrow().as_ref() {
                            // Double-buffered paint: copy frozen screen + zoomed 11x11 pixel loupe!
                            BitBlt(st.hdc_buf, 0, 0, st.width, st.height, st.hdc_snap, 0, 0, SRCCOPY);

                            let loupe_size = 99;
                            let ox = if st.cursor_x > st.width - 140 { -loupe_size - 24 } else { 24 };
                            let oy = if st.cursor_y > st.height - 140 { -loupe_size - 24 } else { 24 };
                            let lx = st.cursor_x + ox;
                            let ly = st.cursor_y + oy;

                            // Outer border frame
                            let outer = Rect {
                                left: lx - 3,
                                top: ly - 3,
                                right: lx + loupe_size + 3,
                                bottom: ly + loupe_size + 3,
                            };
                            let dark_br = CreateSolidBrush(0x001E1C1C);
                            FillRect(st.hdc_buf, &outer, dark_br);
                            DeleteObject(dark_br);

                            // Zoomed 11x11 pixels around exact cursor
                            StretchBlt(
                                st.hdc_buf,
                                lx,
                                ly,
                                loupe_size,
                                loupe_size,
                                st.hdc_snap,
                                (st.cursor_x - 5).clamp(0, st.width - 11),
                                (st.cursor_y - 5).clamp(0, st.height - 11),
                                11,
                                11,
                                SRCCOPY,
                            );

                            // Center pixel highlight box
                            let cell_px = loupe_size / 11;
                            let center_rc = Rect {
                                left: lx + 5 * cell_px,
                                top: ly + 5 * cell_px,
                                right: lx + 6 * cell_px,
                                bottom: ly + 6 * cell_px,
                            };
                            let white_br = CreateSolidBrush(0x00FFFFFF);
                            FrameRect(st.hdc_buf, &center_rc, white_br);
                            DeleteObject(white_br);

                            // Blit finished frame to screen in one atomic call
                            BitBlt(hdc, 0, 0, st.width, st.height, st.hdc_buf, 0, 0, SRCCOPY);
                        }
                    });
                    EndPaint(hwnd, &ps);
                }
                0
            }
            WM_MOUSEMOVE => {
                let x = (l_param & 0xFFFF) as i16 as i32;
                let y = ((l_param >> 16) & 0xFFFF) as i16 as i32;
                STATE.with(|cell| {
                    if let Some(st) = cell.borrow_mut().as_mut() {
                        st.cursor_x = x;
                        st.cursor_y = y;
                    }
                });
                unsafe {
                    InvalidateRect(hwnd, std::ptr::null(), 0);
                }
                0
            }
            WM_LBUTTONDOWN | WM_POINTERDOWN => {
                let mut pt = Point { x: 0, y: 0 };
                unsafe { GetCursorPos(&mut pt) };
                STATE.with(|cell| {
                    if let Some(st) = cell.borrow_mut().as_mut() {
                        st.picked = Some(sample_hex(st.hdc_snap, pt.x, pt.y, st.width, st.height));
                    }
                });
                unsafe {
                    ReleaseCapture();
                    DestroyWindow(hwnd);
                }
                0
            }
            WM_RBUTTONDOWN => {
                unsafe {
                    ReleaseCapture();
                    DestroyWindow(hwnd);
                }
                0
            }
            WM_KEYDOWN | WM_SYSKEYDOWN => {
                if w_param == VK_ESCAPE || w_param == VK_TAB {
                    unsafe {
                        ReleaseCapture();
                        DestroyWindow(hwnd);
                    }
                }
                0
            }
            WM_KEYUP | WM_SYSKEYUP => {
                if w_param == VK_MENU {
                    let mut should_close = false;
                    STATE.with(|cell| {
                        if let Some(st) = cell.borrow_mut().as_mut() {
                            if st.release_alt_to_pick {
                                // Only close eyedropper on Alt release — never pick without clicking!
                                should_close = true;
                            }
                        }
                    });
                    if should_close {
                        unsafe {
                            ReleaseCapture();
                            DestroyWindow(hwnd);
                        }
                    }
                }
                0
            }
            WM_TIMER => {
                // Backup check for Alt release in case window focus changed
                let alt_down = unsafe { (GetAsyncKeyState(VK_MENU as i32) as u16 & 0x8000) != 0 };
                let mut should_close = false;
                STATE.with(|cell| {
                    if let Some(st) = cell.borrow_mut().as_mut() {
                        if st.release_alt_to_pick && !alt_down {
                            // Only close eyedropper on Alt release — never pick without clicking!
                            should_close = true;
                        }
                    }
                });
                if should_close {
                    unsafe {
                        ReleaseCapture();
                        DestroyWindow(hwnd);
                    }
                }
                0
            }
            WM_DESTROY => {
                unsafe {
                    KillTimer(hwnd, 1);
                    PostQuitMessage(0);
                }
                0
            }
            _ => unsafe { DefWindowProcW(hwnd, msg, w_param, l_param) },
        }
    }

    /// Opens an invisible-freeze native Win32 overlay over the entire monitor (Sparkie never resizes or flickers!).
    pub fn pick_color(release_alt_to_pick: bool) -> Result<Option<String>, String> {
        std::thread::spawn(move || unsafe {
            let sw = GetSystemMetrics(SM_CXSCREEN);
            let sh = GetSystemMetrics(SM_CYSCREEN);
            if sw <= 0 || sh <= 0 {
                return Err("Invalid screen size".into());
            }

            let hdc_screen = GetDC(0);
            if hdc_screen == 0 {
                return Err("Failed to acquire screen DC".into());
            }

            // Capture exact screen snapshot into memory bitmap
            let hdc_snap = CreateCompatibleDC(hdc_screen);
            let hbm_snap = CreateCompatibleBitmap(hdc_screen, sw, sh);
            let old_snap = SelectObject(hdc_snap, hbm_snap);
            BitBlt(hdc_snap, 0, 0, sw, sh, hdc_screen, 0, 0, SRCCOPY);

            // Backbuffer for flicker-free loupe drawing
            let hdc_buf = CreateCompatibleDC(hdc_screen);
            let hbm_buf = CreateCompatibleBitmap(hdc_screen, sw, sh);
            let old_buf = SelectObject(hdc_buf, hbm_buf);

            ReleaseDC(0, hdc_screen);

            let mut pt = Point { x: sw / 2, y: sh / 2 };
            GetCursorPos(&mut pt);

            STATE.with(|cell| {
                *cell.borrow_mut() = Some(OverlayState {
                    hdc_snap,
                    hdc_buf,
                    width: sw,
                    height: sh,
                    cursor_x: pt.x,
                    cursor_y: pt.y,
                    release_alt_to_pick,
                    picked: None,
                });
            });

            let h_instance = GetModuleHandleW(std::ptr::null());
            let class_name: Vec<u16> = "SparkieEyedropperOverlay\0".encode_utf16().collect();
            let wc = WndClassW {
                style: 0,
                lpfn_wnd_proc: wnd_proc,
                cb_cls_extra: 0,
                cb_wnd_extra: 0,
                h_instance,
                h_icon: 0,
                h_cursor: LoadCursorW(0, IDC_CROSS),
                hbr_background: 0,
                lpsz_menu_name: std::ptr::null(),
                lpsz_class_name: class_name.as_ptr(),
            };
            RegisterClassW(&wc);

            let title: Vec<u16> = "\0".encode_utf16().collect();
            let hwnd = CreateWindowExW(
                WS_EX_TOPMOST | WS_EX_TOOLWINDOW,
                class_name.as_ptr(),
                title.as_ptr(),
                WS_POPUP | WS_VISIBLE,
                0,
                0,
                sw,
                sh,
                0,
                0,
                h_instance,
                0,
            );

            if hwnd != 0 {
                SetForegroundWindow(hwnd);
                SetCapture(hwnd);
                SetCursor(LoadCursorW(0, IDC_CROSS));
                if release_alt_to_pick {
                    SetTimer(hwnd, 1, 25, 0);
                }

                let mut msg: Msg = std::mem::zeroed();
                while GetMessageW(&mut msg, 0, 0, 0) > 0 {
                    TranslateMessage(&msg);
                    DispatchMessageW(&msg);
                }
            }

            let result = STATE.with(|cell| cell.borrow_mut().take().and_then(|s| s.picked));

            SelectObject(hdc_buf, old_buf);
            DeleteObject(hbm_buf);
            DeleteDC(hdc_buf);

            SelectObject(hdc_snap, old_snap);
            DeleteObject(hbm_snap);
            DeleteDC(hdc_snap);

            Ok(result)
        })
        .join()
        .map_err(|_| "Eyedropper thread panicked".to_string())?
    }
}

#[tauri::command]
async fn pick_screen_color_native(release_alt_to_pick: bool) -> Result<Option<String>, String> {
    #[cfg(target_os = "windows")]
    {
        tauri::async_runtime::spawn_blocking(move || win_eyedropper::pick_color(release_alt_to_pick))
            .await
            .map_err(|e| e.to_string())?
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = release_alt_to_pick;
        Err("Native screen eyedropper is currently implemented for Windows".into())
    }
}

const CHROME_DESKTOP_UA: &str =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

#[cfg(target_os = "windows")]
mod win_embed {
    const GWL_STYLE: i32 = -16;
    const WS_POPUP: u32 = 0x8000_0000;
    const WS_CHILD: u32 = 0x4000_0000;
    const SWP_NOZORDER: u32 = 0x0004;
    const SWP_SHOWWINDOW: u32 = 0x0040;
    const SWP_FRAMECHANGED: u32 = 0x0020;

    #[link(name = "user32")]
    extern "system" {
        fn SetParent(h_wnd_child: isize, h_wnd_new_parent: isize) -> isize;
        fn GetWindowLongPtrW(hwnd: isize, n_index: i32) -> isize;
        fn SetWindowLongPtrW(hwnd: isize, n_index: i32, new_long: isize) -> isize;
        fn SetWindowPos(
            hwnd: isize,
            hwnd_insert_after: isize,
            x: i32,
            y: i32,
            cx: i32,
            cy: i32,
            flags: u32,
        ) -> i32;
    }

    pub fn embed_child(child: isize, parent: isize, x: i32, y: i32, w: i32, h: i32) {
        unsafe {
            SetParent(child, parent);
            let style = GetWindowLongPtrW(child, GWL_STYLE);
            SetWindowLongPtrW(child, GWL_STYLE, (style & !(WS_POPUP as isize)) | (WS_CHILD as isize));
            SetWindowPos(child, 0, x, y, w, h, SWP_NOZORDER | SWP_FRAMECHANGED | SWP_SHOWWINDOW);
        }
    }

    pub fn resize_child(child: isize, x: i32, y: i32, w: i32, h: i32, visible: bool) {
        unsafe {
            let flags = if visible {
                SWP_NOZORDER | SWP_FRAMECHANGED | SWP_SHOWWINDOW
            } else {
                SWP_NOZORDER | SWP_FRAMECHANGED | 0x0080 // SWP_HIDEWINDOW
            };
            SetWindowPos(child, 0, x, y, w, h, flags);
        }
    }
}

#[tauri::command]
async fn open_in_app_browser(
    app: tauri::AppHandle,
    url: String,
    x: f64,
    y: f64,
    width: f64,
    height: f64,
) -> Result<(), String> {
    use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};

    let main_window = app.get_webview_window("main").ok_or("Main window not found")?;
    let scale = main_window.scale_factor().unwrap_or(1.0);
    let px = (x * scale).round() as i32;
    let py = (y * scale).round() as i32;
    let pw = (width * scale).round().max(100.0) as i32;
    let ph = (height * scale).round().max(100.0) as i32;

    if let Some(browser_win) = app.get_webview_window("sparkie-ref-browser") {
        #[cfg(target_os = "windows")]
        {
            if let Ok(browser_hwnd) = browser_win.hwnd() {
                win_embed::resize_child(
                    browser_hwnd.0 as isize,
                    px,
                    py,
                    pw,
                    ph,
                    true,
                );
            }
        }
        let _ = browser_win.show();
        if let Ok(parsed) = url.parse::<tauri::Url>() {
            let _ = browser_win.navigate(parsed);
        }
    } else {
        let parsed = url.parse::<tauri::Url>().map_err(|e| e.to_string())?;

        let win = WebviewWindowBuilder::new(
            &app,
            "sparkie-ref-browser",
            WebviewUrl::External(parsed),
        )
        .title("Sparkie Reference")
        .user_agent(CHROME_DESKTOP_UA)
        .decorations(false)
        .skip_taskbar(true)
        .parent(&main_window)
        .map_err(|e| e.to_string())?
        .inner_size(width.max(100.0), height.max(100.0))
        .build()
        .map_err(|e| e.to_string())?;

        #[cfg(target_os = "windows")]
        {
            if let (Ok(main_hwnd), Ok(browser_hwnd)) = (main_window.hwnd(), win.hwnd()) {
                win_embed::embed_child(
                    browser_hwnd.0 as isize,
                    main_hwnd.0 as isize,
                    px,
                    py,
                    pw,
                    ph,
                );
            }
        }

        let _ = win.show();
    }

    Ok(())
}

#[tauri::command]
async fn set_in_app_browser_bounds(
    app: tauri::AppHandle,
    x: f64,
    y: f64,
    width: f64,
    height: f64,
    visible: bool,
) -> Result<(), String> {
    use tauri::Manager;

    let scale = app
        .get_webview_window("main")
        .and_then(|w| w.scale_factor().ok())
        .unwrap_or(1.0);
    let px = (x * scale).round() as i32;
    let py = (y * scale).round() as i32;
    let pw = (width * scale).round().max(100.0) as i32;
    let ph = (height * scale).round().max(100.0) as i32;

    if let Some(browser_win) = app.get_webview_window("sparkie-ref-browser") {
        #[cfg(target_os = "windows")]
        {
            if let Ok(browser_hwnd) = browser_win.hwnd() {
                win_embed::resize_child(
                    browser_hwnd.0 as isize,
                    px,
                    py,
                    pw,
                    ph,
                    visible,
                );
            }
        }
        if visible {
            let _ = browser_win.show();
        } else {
            let _ = browser_win.hide();
        }
    }
    Ok(())
}

#[tauri::command]
async fn navigate_in_app_browser(app: tauri::AppHandle, url: String) -> Result<(), String> {
    use tauri::Manager;
    if let Some(browser_win) = app.get_webview_window("sparkie-ref-browser") {
        let parsed = url.parse::<tauri::Url>().map_err(|e| e.to_string())?;
        browser_win.navigate(parsed).map_err(|e| e.to_string())?;
        let _ = browser_win.show();
    }
    Ok(())
}

#[tauri::command]
async fn hide_in_app_browser(app: tauri::AppHandle) -> Result<(), String> {
    use tauri::Manager;
    if let Some(browser_win) = app.get_webview_window("sparkie-ref-browser") {
        let _ = browser_win.hide();
    }
    Ok(())
}

#[cfg(target_os = "windows")]
mod win_file_dialog {
    use std::ffi::OsString;
    use std::os::windows::ffi::OsStringExt;

    const OFN_OVERWRITEPROMPT: u32 = 0x0000_0002;
    const OFN_NOCHANGEDIR: u32 = 0x0000_0008;
    const OFN_PATHMUSTEXIST: u32 = 0x0000_0800;
    const OFN_FILEMUSTEXIST: u32 = 0x0000_1000;
    const OFN_EXPLORER: u32 = 0x0008_0000;

    #[repr(C)]
    struct OpenFileNameW {
        l_struct_size: u32,
        hwnd_owner: isize,
        h_instance: isize,
        lpstr_filter: *const u16,
        lpstr_custom_filter: *mut u16,
        n_max_cust_filter: u32,
        n_filter_index: u32,
        lpstr_file: *mut u16,
        n_max_file: u32,
        lpstr_file_title: *mut u16,
        n_max_file_title: u32,
        lpstr_initial_dir: *const u16,
        lpstr_title: *const u16,
        flags: u32,
        n_file_offset: u16,
        n_file_extension: u16,
        lpstr_def_ext: *const u16,
        l_cust_data: isize,
        lpfn_hook: isize,
        lp_template_name: *const u16,
        pv_reserved: *mut std::ffi::c_void,
        dw_reserved: u32,
        flags_ex: u32,
    }

    #[link(name = "comdlg32")]
    extern "system" {
        fn GetSaveFileNameW(lpofn: *mut OpenFileNameW) -> i32;
        fn GetOpenFileNameW(lpofn: *mut OpenFileNameW) -> i32;
    }

    pub fn pick_save_path(default_name: &str) -> Option<String> {
        let mut buf: Vec<u16> = vec![0u16; 32768];
        let encoded: Vec<u16> = default_name.encode_utf16().collect();
        let copy_len = encoded.len().min(buf.len() - 1);
        buf[..copy_len].copy_from_slice(&encoded[..copy_len]);

        let filter: Vec<u16> = "Sparkie Project (*.sparkie)\0*.sparkie\0All Files (*.*)\0*.*\0\0"
            .encode_utf16()
            .collect();
        let def_ext: Vec<u16> = "sparkie\0".encode_utf16().collect();
        let title: Vec<u16> = "Save Sparkie Project\0".encode_utf16().collect();

        let mut ofn = OpenFileNameW {
            l_struct_size: std::mem::size_of::<OpenFileNameW>() as u32,
            hwnd_owner: 0,
            h_instance: 0,
            lpstr_filter: filter.as_ptr(),
            lpstr_custom_filter: std::ptr::null_mut(),
            n_max_cust_filter: 0,
            n_filter_index: 1,
            lpstr_file: buf.as_mut_ptr(),
            n_max_file: buf.len() as u32,
            lpstr_file_title: std::ptr::null_mut(),
            n_max_file_title: 0,
            lpstr_initial_dir: std::ptr::null(),
            lpstr_title: title.as_ptr(),
            flags: OFN_OVERWRITEPROMPT | OFN_PATHMUSTEXIST | OFN_NOCHANGEDIR | OFN_EXPLORER,
            n_file_offset: 0,
            n_file_extension: 0,
            lpstr_def_ext: def_ext.as_ptr(),
            l_cust_data: 0,
            lpfn_hook: 0,
            lp_template_name: std::ptr::null(),
            pv_reserved: std::ptr::null_mut(),
            dw_reserved: 0,
            flags_ex: 0,
        };

        let ok = unsafe { GetSaveFileNameW(&mut ofn) };
        if ok != 0 {
            let end = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
            Some(OsString::from_wide(&buf[..end]).to_string_lossy().into_owned())
        } else {
            None
        }
    }

    pub fn pick_open_path() -> Option<String> {
        let mut buf: Vec<u16> = vec![0u16; 32768];
        let filter: Vec<u16> = "Sparkie Project (*.sparkie)\0*.sparkie\0All Files (*.*)\0*.*\0\0"
            .encode_utf16()
            .collect();
        let title: Vec<u16> = "Open Sparkie Project\0".encode_utf16().collect();

        let mut ofn = OpenFileNameW {
            l_struct_size: std::mem::size_of::<OpenFileNameW>() as u32,
            hwnd_owner: 0,
            h_instance: 0,
            lpstr_filter: filter.as_ptr(),
            lpstr_custom_filter: std::ptr::null_mut(),
            n_max_cust_filter: 0,
            n_filter_index: 1,
            lpstr_file: buf.as_mut_ptr(),
            n_max_file: buf.len() as u32,
            lpstr_file_title: std::ptr::null_mut(),
            n_max_file_title: 0,
            lpstr_initial_dir: std::ptr::null(),
            lpstr_title: title.as_ptr(),
            flags: OFN_FILEMUSTEXIST | OFN_PATHMUSTEXIST | OFN_NOCHANGEDIR | OFN_EXPLORER,
            n_file_offset: 0,
            n_file_extension: 0,
            lpstr_def_ext: std::ptr::null(),
            l_cust_data: 0,
            lpfn_hook: 0,
            lp_template_name: std::ptr::null(),
            pv_reserved: std::ptr::null_mut(),
            dw_reserved: 0,
            flags_ex: 0,
        };

        let ok = unsafe { GetOpenFileNameW(&mut ofn) };
        if ok != 0 {
            let end = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
            Some(OsString::from_wide(&buf[..end]).to_string_lossy().into_owned())
        } else {
            None
        }
    }
}

#[tauri::command]
async fn pick_save_sparkie_path(default_name: String) -> Result<Option<String>, String> {
    #[cfg(target_os = "windows")]
    {
        let (tx, rx) = std::sync::mpsc::channel();
        std::thread::spawn(move || {
            let res = win_file_dialog::pick_save_path(&default_name);
            let _ = tx.send(res);
        });
        rx.recv().map_err(|e| e.to_string())
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = default_name;
        Ok(None)
    }
}

#[tauri::command]
async fn pick_open_sparkie_path() -> Result<Option<String>, String> {
    #[cfg(target_os = "windows")]
    {
        let (tx, rx) = std::sync::mpsc::channel();
        std::thread::spawn(move || {
            let res = win_file_dialog::pick_open_path();
            let _ = tx.send(res);
        });
        rx.recv().map_err(|e| e.to_string())
    }
    #[cfg(not(target_os = "windows"))]
    {
        Ok(None)
    }
}

#[tauri::command]
async fn write_sparkie_file(path: String, content: String) -> Result<(), String> {
    // Atomic write via temporary file so a crash mid-save never corrupts an existing .sparkie file
    let tmp_path = format!("{}.sparkie.tmp", path);
    std::fs::write(&tmp_path, content.as_bytes()).map_err(|e| e.to_string())?;
    if let Err(_) = std::fs::rename(&tmp_path, &path) {
        // Fallback if target is locked or cross-device
        std::fs::write(&path, content.as_bytes()).map_err(|e| e.to_string())?;
        let _ = std::fs::remove_file(&tmp_path);
    }
    Ok(())
}

#[tauri::command]
async fn read_sparkie_file(path: String) -> Result<String, String> {
    std::fs::read_to_string(&path).map_err(|e| e.to_string())
}

#[tauri::command]
fn open_in_default_browser(url: String) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("cmd")
            .args(["/C", "start", "", &url])
            .spawn()
            .map_err(|e| e.to_string())?;
        Ok(())
    }
    #[cfg(not(target_os = "windows"))]
    {
        Err("Opening default browser is currently configured for Windows".into())
    }
}

#[cfg(target_os = "windows")]
mod win_tablet {
    const TABLET_DISABLE_PRESSANDHOLD: isize = 0x0000_0001;
    const TABLET_DISABLE_PENTAPFEEDBACK: isize = 0x0000_0008;
    const TABLET_DISABLE_PENBARRELFEEDBACK: isize = 0x0000_0010;
    const TABLET_DISABLE_FLICKS: isize = 0x0001_0000;
    const TABLET_FLAGS: isize = TABLET_DISABLE_PRESSANDHOLD
        | TABLET_DISABLE_PENTAPFEEDBACK
        | TABLET_DISABLE_PENBARRELFEEDBACK
        | TABLET_DISABLE_FLICKS;

    #[link(name = "user32")]
    extern "system" {
        fn SetPropW(hwnd: isize, lp_string: *const u16, h_data: isize) -> i32;
        fn EnumChildWindows(
            hwnd_parent: isize,
            lp_enum_func: extern "system" fn(isize, isize) -> i32,
            l_param: isize,
        ) -> i32;
    }

    fn apply_to_hwnd(hwnd: isize) {
        let prop_name: Vec<u16> = "MicrosoftTabletPenServiceProperty\0"
            .encode_utf16()
            .collect();
        unsafe {
            SetPropW(hwnd, prop_name.as_ptr(), TABLET_FLAGS);
        }
    }

    extern "system" fn enum_child_proc(hwnd: isize, _l_param: isize) -> i32 {
        apply_to_hwnd(hwnd);
        1
    }

    pub fn disable_ink_gestures(hwnd: isize) {
        apply_to_hwnd(hwnd);
        unsafe {
            EnumChildWindows(hwnd, enum_child_proc, 0);
        }
    }
}

fn encode_base64(bytes: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(((bytes.len() + 2) / 3) * 4);
    let mut i = 0;
    while i < bytes.len() {
        let b0 = bytes[i];
        let b1 = if i + 1 < bytes.len() { bytes[i + 1] } else { 0 };
        let b2 = if i + 2 < bytes.len() { bytes[i + 2] } else { 0 };
        out.push(TABLE[(b0 >> 2) as usize] as char);
        out.push(TABLE[(((b0 & 0x03) << 4) | (b1 >> 4)) as usize] as char);
        if i + 1 < bytes.len() {
            out.push(TABLE[(((b1 & 0x0F) << 2) | (b2 >> 6)) as usize] as char);
        } else {
            out.push('=');
        }
        if i + 2 < bytes.len() {
            out.push(TABLE[(b2 & 0x3F) as usize] as char);
        } else {
            out.push('=');
        }
        i += 3;
    }
    out
}

#[tauri::command]
async fn fetch_image_data_url(url: String) -> Result<String, String> {
    if !url.starts_with("http://") && !url.starts_with("https://") {
        return Err("Only http(s) URLs are supported".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let mut cmd = std::process::Command::new("curl");
        cmd.args([
            "-sL",
            "--max-time",
            "15",
            "-A",
            CHROME_DESKTOP_UA,
            &url,
        ]);
        #[cfg(target_os = "windows")]
        {
            use std::os::windows::process::CommandExt;
            cmd.creation_flags(0x08000000); // CREATE_NO_WINDOW
        }
        let output = cmd.output().map_err(|e| format!("Failed to fetch image: {}", e))?;
        if !output.status.success() || output.stdout.is_empty() {
            return Err("Could not download remote image".into());
        }
        let bytes = output.stdout;
        let mime = if bytes.starts_with(&[0x89, 0x50, 0x4E, 0x47]) {
            "image/png"
        } else if bytes.starts_with(b"RIFF") && bytes.len() > 12 && &bytes[8..12] == b"WEBP" {
            "image/webp"
        } else if bytes.starts_with(b"GIF8") {
            "image/gif"
        } else {
            "image/jpeg"
        };
        Ok(format!("data:{};base64,{}", mime, encode_base64(&bytes)))
    })
    .await
    .map_err(|e| e.to_string())?
}

static SYSTEM_FONTS_CACHE: std::sync::OnceLock<Vec<String>> = std::sync::OnceLock::new();

#[tauri::command]
async fn list_system_fonts() -> Result<Vec<String>, String> {
    if let Some(cached) = SYSTEM_FONTS_CACHE.get() {
        return Ok(cached.clone());
    }
    let fonts = tauri::async_runtime::spawn_blocking(|| -> Vec<String> {
        #[cfg(target_os = "windows")]
        {
            use std::os::windows::process::CommandExt;
            let mut cmd = std::process::Command::new("powershell");
            cmd.args([
                "-NoProfile",
                "-NonInteractive",
                "-Command",
                "Add-Type -AssemblyName System.Drawing; (New-Object System.Drawing.Text.InstalledFontCollection).Families | ForEach-Object { $_.Name }",
            ]);
            cmd.creation_flags(0x08000000); // CREATE_NO_WINDOW
            if let Ok(output) = cmd.output() {
                if output.status.success() {
                    let stdout = String::from_utf8_lossy(&output.stdout);
                    let mut set = std::collections::BTreeSet::new();
                    for line in stdout.lines() {
                        let name = line.trim();
                        if !name.is_empty() && !name.starts_with('@') {
                            set.insert(name.to_string());
                        }
                    }
                    return set.into_iter().collect();
                }
            }
        }
        Vec::new()
    })
    .await
    .map_err(|e| e.to_string())?;

    if !fonts.is_empty() {
        let _ = SYSTEM_FONTS_CACHE.set(fonts.clone());
    }
    Ok(fonts)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .setup(|app| {
            #[cfg(target_os = "windows")]
            {
                use tauri::Manager;
                if let Some(window) = app.get_webview_window("main") {
                    if let Ok(hwnd) = window.hwnd() {
                        let raw_hwnd = hwnd.0 as isize;
                        win_tablet::disable_ink_gestures(raw_hwnd);
                        std::thread::spawn(move || {
                            std::thread::sleep(std::time::Duration::from_millis(600));
                            win_tablet::disable_ink_gestures(raw_hwnd);
                            std::thread::sleep(std::time::Duration::from_millis(1200));
                            win_tablet::disable_ink_gestures(raw_hwnd);
                        });
                    }
                }
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            pick_screen_color_native,
            open_in_default_browser,
            open_in_app_browser,
            set_in_app_browser_bounds,
            navigate_in_app_browser,
            hide_in_app_browser,
            pick_save_sparkie_path,
            pick_open_sparkie_path,
            write_sparkie_file,
            read_sparkie_file,
            fetch_image_data_url,
            list_system_fonts
        ])
        .run(tauri::generate_context!())
        .expect("error while running Sparkie");
}
