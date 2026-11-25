/**
 * Detects whether Sparkie is running inside the standalone Tauri v2 desktop shell
 * vs. a standard web browser.
 */
export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

/**
 * Pins or unpins the standalone Sparkie window on top of all other apps (PureRef style).
 * Returns true if native pinning succeeded, false if running in a browser tab.
 */
export async function setWindowAlwaysOnTop(pinned: boolean): Promise<boolean> {
  if (!isTauriRuntime()) {
    return false;
  }
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().setAlwaysOnTop(pinned);
  return true;
}

export interface ScreenCursorSample {
  hex: string;
  mouse_down: boolean;
  escape_down: boolean;
}

/**
 * Samples the exact pixel color under the OS cursor anywhere on screen (Tauri Windows native).
 */
export async function sampleScreenCursor(): Promise<ScreenCursorSample | null> {
  if (!isTauriRuntime()) return null;
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<ScreenCursorSample>('sample_screen_cursor');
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
