import React, { useCallback, useEffect, useState } from 'react';
import { TopBar } from './components/TopBar';
import { InfiniteCanvas } from './components/InfiniteCanvas';
import { WorkspaceShell } from './components/WorkspaceShell';
import { FoldersView } from './components/FoldersView';
import { BrowserView } from './components/BrowserView';
import { useCanvasStore } from './store/useCanvasStore';
import { setActivePressureConfig } from './utils/strokes';
import { isTauriRuntime, pickBrowserScreenColor, pickScreenColorNative } from './utils/desktop';
import { getColorName } from './utils/colorNames';
import type { PaletteItem } from './types/canvas';

export const App: React.FC = () => {
  const theme = useCanvasStore((s) => s.theme);
  const activeTab = useCanvasStore((s) => s.activeTab);
  const grayscaleMode = useCanvasStore((s) => s.grayscaleMode);
  const toast = useCanvasStore((s) => s.toast);
  const eyedropperTarget = useCanvasStore((s) => s.eyedropperTarget);
  const allowPenToType = useCanvasStore((s) => s.allowPenToType);
  const autoSaveMode = useCanvasStore((s) => s.autoSaveMode);
  const pressureCurve = useCanvasStore((s) => s.pressureCurve);
  const pressureAffectsSize = useCanvasStore((s) => s.pressureAffectsSize);
  const pressureAffectsOpacity = useCanvasStore((s) => s.pressureAffectsOpacity);
  const saveNow = useCanvasStore((s) => s.saveNow);
  const hydrate = useCanvasStore((s) => s.hydrate);

  const [penActive, setPenActive] = useState(false);

  useEffect(() => {
    setActivePressureConfig(pressureCurve, pressureAffectsSize, pressureAffectsOpacity);
  }, [pressureCurve, pressureAffectsSize, pressureAffectsOpacity]);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  // Periodic 30-min Auto-Save + Ctrl+S manual save + save before closing window
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void saveNow(false);
      }
    };
    const onBeforeUnload = () => {
      void saveNow(true);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('beforeunload', onBeforeUnload);

    let interval: ReturnType<typeof setInterval> | null = null;
    if (autoSaveMode === '30min') {
      interval = setInterval(() => {
        void saveNow(true);
      }, 30 * 60 * 1000);
    }

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('beforeunload', onBeforeUnload);
      if (interval) clearInterval(interval);
    };
  }, [autoSaveMode, saveNow]);

  // Block Windows Ink Pen-to-Type / Shell Handwriting whenever the stylus is hovering or tapping
  useEffect(() => {
    if (allowPenToType) {
      setPenActive(false);
      return;
    }

    const onPointerEvent = (e: PointerEvent) => {
      if (e.pointerType === 'pen') {
        setPenActive(true);
        if (e.type === 'pointerdown') {
          const active = document.activeElement as HTMLElement | null;
          if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) {
            active.blur();
          }
          const target = e.target as HTMLElement | null;
          if (target?.closest('input[type="text"], input:not([type]), textarea')) {
            e.preventDefault();
          }
        }
      } else if (e.pointerType === 'mouse' || e.pointerType === 'touch') {
        setPenActive(false);
      }
    };

    window.addEventListener('pointermove', onPointerEvent, true);
    window.addEventListener('pointerdown', onPointerEvent, true);
    return () => {
      window.removeEventListener('pointermove', onPointerEvent, true);
      window.removeEventListener('pointerdown', onPointerEvent, true);
    };
  }, [allowPenToType]);

  useEffect(() => {
    if (theme === 'babypink') {
      document.documentElement.removeAttribute('data-theme');
    } else {
      document.documentElement.setAttribute('data-theme', theme);
    }
  }, [theme]);

  const commitPickedColor = useCallback((hex: string) => {
    const store = useCanvasStore.getState();
    const target = store.eyedropperTarget;
    const autoName = getColorName(hex);

    if (target?.type === 'palette') {
      const targetItem = store.items.find(
        (i): i is PaletteItem => i.id === target.itemId && i.type === 'palette'
      );
      if (targetItem) {
        store.pushHistory();
        const nextSwatches = [
          ...targetItem.swatches,
          { id: `sw-${Date.now()}`, hex, label: autoName },
        ];
        store.updateItem(targetItem.id, {
          swatches: nextSwatches,
          height: Math.max(targetItem.height, 114 + nextSwatches.length * 46),
        });
      }
    } else {
      store.setBrushColor(hex);
      if (store.tool === 'select' || store.tool === 'hand' || store.tool === 'eraser') {
        store.setTool('fountain');
      }
    }
    navigator.clipboard?.writeText(hex).catch(() => {});
    store.showToast(`Picked ${autoName} (${hex})`);
    store.stopEyedropper();
  }, []);

  // Launch zero-flicker Native Win32 Eyedropper Overlay (Sparkie's main window NEVER resizes!)
  useEffect(() => {
    if (!eyedropperTarget) return;
    let cancelled = false;

    void (async () => {
      try {
        const picked = isTauriRuntime()
          ? await pickScreenColorNative(Boolean(eyedropperTarget.triggeredByAlt))
          : await pickBrowserScreenColor();

        if (cancelled) return;
        if (picked) {
          commitPickedColor(picked);
        } else {
          useCanvasStore.getState().stopEyedropper();
        }
      } catch {
        if (!cancelled) {
          useCanvasStore.getState().stopEyedropper();
          useCanvasStore.getState().showToast('Could not open screen eyedropper');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [eyedropperTarget, commitPickedColor]);

  return (
    <div
      className={`h-screen w-screen flex flex-col overflow-hidden cursor-sparkie-select ${
        grayscaleMode ? 'grayscale-mode' : ''
      } ${penActive && !allowPenToType ? 'pen-no-type' : ''}`}
    >
      <TopBar />
      {activeTab === 'folders' && <FoldersView />}
      {activeTab === 'browser' && <BrowserView />}
      <div className={activeTab === 'canvas' ? 'flex-1 flex relative overflow-hidden min-h-0' : 'hidden'}>
        <WorkspaceShell>
          <InfiniteCanvas />
        </WorkspaceShell>
      </div>

      {toast && (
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
