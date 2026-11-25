import React, { useEffect } from 'react';
import { Pipette } from 'lucide-react';
import { TopBar } from './components/TopBar';
import { InfiniteCanvas } from './components/InfiniteCanvas';
import { Toolbar } from './components/Toolbar';
import { BrushSizeSlider } from './components/BrushSizeSlider';
import { useCanvasStore } from './store/useCanvasStore';
import { isTauriRuntime, pickBrowserScreenColor, sampleScreenCursor } from './utils/desktop';
import type { PaletteItem } from './types/canvas';

export const App: React.FC = () => {
  const theme = useCanvasStore((s) => s.theme);
  const grayscaleMode = useCanvasStore((s) => s.grayscaleMode);
  const toast = useCanvasStore((s) => s.toast);
  const eyedropperTarget = useCanvasStore((s) => s.eyedropperTarget);
  const eyedropperPreviewHex = useCanvasStore((s) => s.eyedropperPreviewHex);
  const allowPenToType = useCanvasStore((s) => s.allowPenToType);
  const hydrate = useCanvasStore((s) => s.hydrate);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  // Block stylus taps from focusing text inputs / triggering Windows Ink handwriting when disabled
  useEffect(() => {
    if (allowPenToType) return;
    const blockPenTextFocus = (e: PointerEvent) => {
      if (e.pointerType !== 'pen') return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('input[type="text"], input:not([type]), textarea, [contenteditable="true"]')) {
        e.preventDefault();
      }
    };
    window.addEventListener('pointerdown', blockPenTextFocus, true);
    return () => window.removeEventListener('pointerdown', blockPenTextFocus, true);
  }, [allowPenToType]);

  useEffect(() => {
    if (theme === 'babypink') {
      document.documentElement.removeAttribute('data-theme');
    } else {
      document.documentElement.setAttribute('data-theme', theme);
    }
  }, [theme]);

  // Native Windows Screen Eyedropper loop (Tauri) + Browser EyeDropper fallback
  useEffect(() => {
    if (!eyedropperTarget) return;

    const commitColor = (hex: string) => {
      const store = useCanvasStore.getState();
      if (eyedropperTarget.type === 'palette') {
        const targetItem = store.items.find(
          (i): i is PaletteItem => i.id === eyedropperTarget.itemId && i.type === 'palette'
        );
        if (targetItem) {
          store.pushHistory();
          const nextSwatches = [
            ...targetItem.swatches,
            { id: `sw-${Date.now()}`, hex, label: 'Picked' },
          ];
          store.updateItem(targetItem.id, {
            swatches: nextSwatches,
            height: Math.max(targetItem.height, 92 + nextSwatches.length * 44),
          });
        }
      } else {
        store.setBrushColor(hex);
        if (store.tool === 'select' || store.tool === 'hand' || store.tool === 'eraser') {
          store.setTool('fountain');
        }
      }
      navigator.clipboard?.writeText(hex).catch(() => {});
      store.showToast(`Picked ${hex} (copied!)`);
      store.stopEyedropper();
    };

    if (!isTauriRuntime()) {
      void (async () => {
        const picked = await pickBrowserScreenColor();
        if (picked) {
          commitColor(picked);
        } else {
          useCanvasStore.getState().stopEyedropper();
          useCanvasStore
            .getState()
            .showToast('Screen Eyedropper requires the Desktop app or Chrome/Edge');
        }
      })();
      return;
    }

    let cancelled = false;
    let readyForClick = false;
    let busy = false;

    const timer = setInterval(async () => {
      if (cancelled || busy) return;
      busy = true;
      try {
        const sample = await sampleScreenCursor();
        if (!sample || cancelled) return;

        useCanvasStore.getState().setEyedropperPreviewHex(sample.hex);

        if (sample.escape_down) {
          useCanvasStore.getState().stopEyedropper();
          useCanvasStore.getState().showToast('Eyedropper cancelled');
          return;
        }

        // Wait until the user releases the click that activated the button
        if (!readyForClick) {
          if (!sample.mouse_down) {
            readyForClick = true;
          }
          return;
        }

        if (sample.mouse_down) {
          commitColor(sample.hex);
        }
      } catch {
        useCanvasStore.getState().stopEyedropper();
      } finally {
        busy = false;
      }
    }, 35);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [eyedropperTarget]);

  return (
    <div
      className={`h-screen w-screen flex flex-col overflow-hidden ${
        grayscaleMode ? 'grayscale-mode' : ''
      } ${eyedropperTarget ? 'cursor-sparkie-dropper' : 'cursor-sparkie-select'}`}
    >
      <TopBar />
      <InfiniteCanvas />
      <BrushSizeSlider />
      <Toolbar />

      {/* Live Screen Eyedropper Preview Pill */}
      {eyedropperTarget && (
        <div
          className="fixed top-16 left-1/2 -translate-x-1/2 z-50 glass-panel rounded-full px-3.5 py-2 flex items-center gap-2.5 shadow-xl"
          style={{ borderColor: 'var(--accent)' }}
        >
          <span
            className="w-5 h-5 rounded-full border border-black/15 shadow-inner shrink-0"
            style={{ background: eyedropperPreviewHex ?? 'var(--accent)' }}
          />
          <Pipette size={13} style={{ color: 'var(--accent)' }} />
          <span className="font-mono text-xs font-bold" style={{ color: 'var(--text-main)' }}>
            {eyedropperPreviewHex ?? '#......'}
          </span>
          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            Click anywhere on screen to pick • Esc to cancel
          </span>
        </div>
      )}

      {toast && !eyedropperTarget && (
        <div
          className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-1.5 rounded-full text-xs font-semibold text-white shadow-lg pointer-events-none"
          style={{ background: 'var(--accent)' }}
        >
          {toast}
        </div>
      )}
    </div>
  );
};

export default App;
