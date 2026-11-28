import React, { useCallback, useEffect, useRef, useState } from 'react';
import { TopBar } from './components/TopBar';
import { InfiniteCanvas } from './components/InfiniteCanvas';
import { WorkspaceShell } from './components/WorkspaceShell';
import { FoldersView } from './components/FoldersView';
import { BrowserView } from './components/BrowserView';
import { NewTabView } from './components/NewTabView';
import { UpdateBanner } from './components/UpdateBanner';
import { ErrorBoundary } from './components/ErrorBoundary';
import { useCanvasStore } from './store/useCanvasStore';
import { setActivePressureConfig } from './utils/strokes';
import { isTauriRuntime, pickBrowserScreenColor, pickScreenColorNative, hideInAppBrowser } from './utils/desktop';
import { getColorName } from './utils/colorNames';
import type { PaletteItem } from './types/canvas';

export const App: React.FC = () => {
  const theme = useCanvasStore((s) => s.theme);
  const activeTab = useCanvasStore((s) => s.activeTab);
  const isBrowserSplit = useCanvasStore((s) => s.isBrowserSplit);
  const browserSplitRatio = useCanvasStore((s) => s.browserSplitRatio);
  const setBrowserSplitRatio = useCanvasStore((s) => s.setBrowserSplitRatio);
  const grayscaleMode = useCanvasStore((s) => s.grayscaleMode);
  const toast = useCanvasStore((s) => s.toast);
  const loadingMessage = useCanvasStore((s) => s.loadingMessage);
  const isSaving = useCanvasStore((s) => s.isSaving);
  const eyedropperTarget = useCanvasStore((s) => s.eyedropperTarget);
  const allowPenToType = useCanvasStore((s) => s.allowPenToType);
  const autoSaveMode = useCanvasStore((s) => s.autoSaveMode);
  const pressureCurve = useCanvasStore((s) => s.pressureCurve);
  const pressureAffectsSize = useCanvasStore((s) => s.pressureAffectsSize);
  const pressureAffectsOpacity = useCanvasStore((s) => s.pressureAffectsOpacity);
  const sizeDynamics = useCanvasStore((s) => s.sizeDynamics);
  const opacityDynamics = useCanvasStore((s) => s.opacityDynamics);
  const densityDynamics = useCanvasStore((s) => s.densityDynamics);
  const paintAmountDynamics = useCanvasStore((s) => s.paintAmountDynamics);
  const saveNow = useCanvasStore((s) => s.saveNow);
  const saveToSparkieFile = useCanvasStore((s) => s.saveToSparkieFile);
  const openSparkieFile = useCanvasStore((s) => s.openSparkieFile);
  const hydrate = useCanvasStore((s) => s.hydrate);

  const [penActive, setPenActive] = useState(false);
  const [isResizingSplit, setIsResizingSplit] = useState(false);
  const splitContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setActivePressureConfig(pressureCurve, pressureAffectsSize, pressureAffectsOpacity, {
      sizeMin: sizeDynamics.minValue,
      sizeVelocity: sizeDynamics.velocity,
      sizeCurve: sizeDynamics.curve,
      opacityMin: opacityDynamics.minValue,
      opacityVelocity: opacityDynamics.velocity,
      opacityCurve: opacityDynamics.curve,
      densityPressure: densityDynamics.penPressure,
      densityVelocity: densityDynamics.velocity,
      densityMin: densityDynamics.minValue,
      densityCurve: densityDynamics.curve,
      paintPressure: paintAmountDynamics.penPressure,
      paintVelocity: paintAmountDynamics.velocity,
      paintMin: paintAmountDynamics.minValue,
      paintCurve: paintAmountDynamics.curve,
    });
  }, [
    pressureCurve,
    pressureAffectsSize,
    pressureAffectsOpacity,
    sizeDynamics,
    opacityDynamics,
    densityDynamics,
    paintAmountDynamics,
  ]);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  // Periodic 30-min Auto-Save + Ctrl+S manual save + save before closing window
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const inInput = target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA';
      if (inInput) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (e.shiftKey) {
          void saveToSparkieFile(true); // Save As...
        } else {
          void saveToSparkieFile(false); // Quick Save
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        void openSparkieFile();
        return;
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
  }, [autoSaveMode, saveNow, saveToSparkieFile, openSparkieFile]);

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

  // Hide native webview whenever user switches to Folders or turns off Split Screen
  useEffect(() => {
    if (activeTab === 'folders' || (!isBrowserSplit && activeTab === 'canvas')) {
      void hideInAppBrowser();
    }
  }, [activeTab, isBrowserSplit]);

  // Draggable Split-Screen Divider Handler
  const handleSplitDividerPointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    setIsResizingSplit(true);

    const onPointerMove = (ev: PointerEvent) => {
      if (!splitContainerRef.current) return;
      const rect = splitContainerRef.current.getBoundingClientRect();
      const relativeX = ev.clientX - rect.left;
      const newRatio = 1 - relativeX / rect.width;
      setBrowserSplitRatio(newRatio);
    };

    const onPointerUp = () => {
      setIsResizingSplit(false);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  };

  return (
    <div
      className={`h-screen w-screen flex flex-col overflow-hidden cursor-sparkie-select ${
        grayscaleMode ? 'grayscale-mode' : ''
      } ${penActive && !allowPenToType ? 'pen-no-type' : ''} ${isResizingSplit ? 'select-none' : ''}`}
    >
      <TopBar />

      {activeTab === 'folders' && (
        <ErrorBoundary fallbackTitle="Folders dashboard encountered a problem">
          <FoldersView />
        </ErrorBoundary>
      )}
      {activeTab === 'newtab' && (
        <ErrorBoundary fallbackTitle="New tab page encountered a problem">
          <NewTabView />
        </ErrorBoundary>
      )}
      {activeTab === 'browser' && (
        <ErrorBoundary fallbackTitle="Reference browser encountered a problem">
          <BrowserView />
        </ErrorBoundary>
      )}

      {/* Main Canvas View (supports 1-click Split-Screen with Reference Browser) */}
      <div
        ref={splitContainerRef}
        className={
          activeTab === 'canvas'
            ? 'flex-1 flex relative overflow-hidden min-h-0 select-none'
            : 'hidden'
        }
      >
        {/* Left Side: Infinite Canvas + Workspace Docks */}
        <div
          className="relative h-full overflow-hidden flex min-w-[280px]"
          style={{ flex: isBrowserSplit ? 1 - browserSplitRatio : 1 }}
        >
          <ErrorBoundary fallbackTitle="Canvas workspace encountered a problem">
            <WorkspaceShell>
              <InfiniteCanvas />
            </WorkspaceShell>
          </ErrorBoundary>
        </div>

        {/* Draggable Divider between Canvas and Reference Browser */}
        {isBrowserSplit && (
          <div
            onPointerDown={handleSplitDividerPointerDown}
            onDoubleClick={() => setBrowserSplitRatio(0.38)}
            className="w-2 relative group hover:w-2.5 transition-all cursor-col-resize shrink-0 z-30 flex items-center justify-center select-none"
            style={{
              background: 'var(--bg-sidebar)',
              borderLeft: '1px solid var(--border-subtle)',
              borderRight: '1px solid var(--border-subtle)',
            }}
            title="Drag to resize split screen (Double-click to reset)"
          >
            <div
              className="w-1 h-8 rounded-full opacity-40 group-hover:opacity-100 transition-opacity"
              style={{ background: 'var(--accent)' }}
            />
          </div>
        )}

        {/* Right Side: Split Reference Browser */}
        {isBrowserSplit && (
          <div
            className="relative h-full overflow-hidden flex min-w-[280px]"
            style={{ flex: browserSplitRatio }}
          >
            <BrowserView isSplitPane={true} />
            {/* Transparent overlay during divider dragging so iframe doesn't swallow pointer events */}
            {isResizingSplit && <div className="absolute inset-0 z-50 cursor-col-resize" />}
          </div>
        )}
      </div>

      {toast && (
        <div
          className="fixed top-14 left-1/2 -translate-x-1/2 z-[140] px-4 py-1.5 rounded-full text-xs font-semibold text-white shadow-lg pointer-events-none"
          style={{ background: 'var(--accent)' }}
        >
          {toast}
        </div>
      )}

      {/* Global Sparkie Loading Animation Pill (used across Cutout, Palette Extract, Export, Save/Open) */}
      {(loadingMessage || isSaving) && (
        <div
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[150] glass-panel px-4 py-2 rounded-full border shadow-xl flex items-center gap-2.5 pointer-events-none select-none"
          style={{
            background: 'var(--bg-surface)',
            borderColor: 'var(--accent)',
            color: 'var(--text-main)',
          }}
        >
          <span
            className="w-4 h-4 rounded-full border-2 border-t-transparent animate-spin shrink-0"
            style={{ borderColor: 'var(--accent)', borderTopColor: 'transparent' }}
          />
          <span className="text-xs font-semibold tracking-tight">
            {loadingMessage || 'Saving Sparkie board...'}
          </span>
        </div>
      )}
      {/* Auto-Updater Banner (checks GitHub Releases in Tauri Desktop app) */}
      <UpdateBanner />
    </div>
  );
};

export default App;
