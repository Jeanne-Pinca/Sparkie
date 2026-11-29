/**
 * Detects whether Sparkie is running inside the standalone Tauri v2 desktop shell
 * vs. a standard web browser.
 */
export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

/**
 * Pins or unpins the standalone Sparkie window on top of all other apps (PureRef style).
 */
export async function setWindowAlwaysOnTop(pinned: boolean): Promise<boolean> {
  if (!isTauriRuntime()) {
    return false;
  }
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().setAlwaysOnTop(pinned);
  return true;
}

/**
 * Opens an invisible-freeze native Win32 fullscreen eyedropper overlay (Sparkie's main window
 * NEVER resizes, moves, or flickers!). Returns the picked #RRGGBB hex or null if cancelled.
 */
export async function pickScreenColorNative(releaseAltToPick: boolean): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<string | null>('pick_screen_color_native', { releaseAltToPick });
}

/**
 * Opens a URL in the user's OS default browser (e.g. Brave, Chrome, Firefox).
 */
export async function openInDefaultBrowser(url: string): Promise<void> {
  if (isTauriRuntime()) {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('open_in_default_browser', { url });
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

/**
 * Opens or focuses the native in-app Chromium reference browser (Pinterest, YouTube, Google)
 * directly over the split-screen pane of Sparkie's window with the Chrome desktop User-Agent.
 */
export async function openInAppBrowser(
  url: string,
  x: number,
  y: number,
  width: number,
  height: number
): Promise<void> {
  if (!isTauriRuntime()) return;
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('open_in_app_browser', { url, x, y, width, height });
}

export async function setInAppBrowserBounds(
  x: number,
  y: number,
  width: number,
  height: number,
  visible: boolean
): Promise<void> {
  if (!isTauriRuntime()) return;
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('set_in_app_browser_bounds', { x, y, width, height, visible });
}

export async function navigateInAppBrowser(url: string): Promise<void> {
  if (!isTauriRuntime()) return;
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('navigate_in_app_browser', { url });
}

export async function hideInAppBrowser(): Promise<void> {
  if (!isTauriRuntime()) return;
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('hide_in_app_browser');
}

export async function pickSaveSparkiePath(defaultName: string): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<string | null>('pick_save_sparkie_path', { defaultName });
}

export async function pickOpenSparkiePath(): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<string | null>('pick_open_sparkie_path');
}

export async function writeSparkieFileNative(path: string, content: string): Promise<void> {
  if (!isTauriRuntime()) return;
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('write_sparkie_file', { path, content });
}

export async function readSparkieFileNative(path: string): Promise<string> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<string>('read_sparkie_file', { path });
}

export async function fetchImageDataUrlNative(url: string): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  try {
    const { invoke } = await import('@tauri-apps/api/core');
    return await invoke<string>('fetch_image_data_url', { url });
  } catch {
    return null;
  }
}

let cachedSystemFonts: string[] | null = null;

/** Enumerates font families installed on the user's PC (Tauri native on desktop, Local Font Access API on web). */
export async function listSystemFontsNative(): Promise<string[]> {
  if (cachedSystemFonts) return cachedSystemFonts;
  try {
    if (isTauriRuntime()) {
      const { invoke } = await import('@tauri-apps/api/core');
      const fonts = await invoke<string[]>('list_system_fonts');
      if (Array.isArray(fonts) && fonts.length > 0) {
        cachedSystemFonts = fonts;
        return fonts;
      }
    }
    const win = window as unknown as {
      queryLocalFonts?: () => Promise<Array<{ family: string }>>;
    };
    if (win.queryLocalFonts) {
      const list = await win.queryLocalFonts();
      const set = new Set<string>();
      for (const f of list) {
        if (f.family) set.add(f.family);
      }
      const sorted = Array.from(set).sort((a, b) => a.localeCompare(b));
      if (sorted.length > 0) {
        cachedSystemFonts = sorted;
        return sorted;
      }
    }
  } catch {
    // Graceful fallback to curated fonts
  }
  return [];
}

export async function minimizeMainWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().minimize();
}

export async function toggleMaximizeMainWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().toggleMaximize();
}

export async function closeMainWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().close();
}

export async function startDraggingMainWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().startDragging();
}

/**
 * Picks a color from anywhere on screen using the browser EyeDropper API (Chrome/Edge fallback).
 */
export async function pickBrowserScreenColor(): Promise<string | null> {
  const win = window as unknown as {
    EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> };
  };
  if (!win.EyeDropper) {
    return null;
  }
  try {
    const dropper = new win.EyeDropper();
    const result = await dropper.open();
    return result.sRGBHex.toUpperCase();
  } catch {
    return null;
  }
}
