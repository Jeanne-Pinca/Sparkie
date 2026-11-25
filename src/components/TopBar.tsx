import React, { useEffect, useState } from 'react';
import {
  Contrast,
  FolderHeart,
  Globe,
  Layers,
  LayoutGrid,
  Pin,
  Redo2,
  RotateCcw,
  Settings,
  Sparkles,
  Undo2,
} from 'lucide-react';
import { useCanvasStore } from '../store/useCanvasStore';
import { useWorkspaceStore } from '../store/useWorkspaceStore';
import { setWindowAlwaysOnTop } from '../utils/desktop';
import { SettingsModal } from './SettingsModal';
import type { WorkspaceTab } from '../types/canvas';

const TABS: { id: WorkspaceTab; label: string; icon: React.ReactNode }[] = [
  { id: 'folders', label: 'Folders', icon: <FolderHeart size={13} /> },
  { id: 'canvas', label: 'Canvas', icon: <LayoutGrid size={13} /> },
  { id: 'browser', label: 'Browser', icon: <Globe size={13} /> },
];

export const TopBar: React.FC = () => {
  const [settingsOpen, setSettingsOpen] = useState(false);

  const activeTab = useCanvasStore((s) => s.activeTab);
  const layersVisible = useWorkspaceStore((s) => s.panels.layers.visible && !s.zenMode);
  const grayscaleMode = useCanvasStore((s) => s.grayscaleMode);
  const alwaysOnTop = useCanvasStore((s) => s.alwaysOnTop);
  const zoom = useCanvasStore((s) => s.viewport.zoom);
  const canUndo = useCanvasStore((s) => s.past.length > 0);
  const canRedo = useCanvasStore((s) => s.future.length > 0);

  const setActiveTab = useCanvasStore((s) => s.setActiveTab);
  const toggleLayersPanel = () => useWorkspaceStore.getState().togglePanelVisible('layers');
  const toggleGrayscale = useCanvasStore((s) => s.toggleGrayscale);
  const setAlwaysOnTop = useCanvasStore((s) => s.setAlwaysOnTop);
  const resetViewport = useCanvasStore((s) => s.resetViewport);
  const undo = useCanvasStore((s) => s.undo);
  const redo = useCanvasStore((s) => s.redo);
  const showToast = useCanvasStore((s) => s.showToast);

  const handleTogglePin = async () => {
    const next = !alwaysOnTop;
    try {
      const appliedNatively = await setWindowAlwaysOnTop(next);
      if (appliedNatively) {
        setAlwaysOnTop(next);
        showToast(next ? 'Pinned Always on Top' : 'Unpinned window');
      } else {
        showToast('Always on Top activates in the Tauri Desktop app!');
      }
    } catch {
      showToast('Could not toggle Always on Top');
    }
  };

  // Global keyboard shortcuts: Ctrl+Z (Undo), Ctrl+Y / Ctrl+Shift+Z (Redo), Ctrl+Shift+A (Pin), G (Grayscale)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const inInput = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA';

      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        void handleTogglePin();
        return;
      }

      if (!inInput && (e.ctrlKey || e.metaKey)) {
        const key = e.key.toLowerCase();
        if (key === 'z' && !e.shiftKey) {
          e.preventDefault();
          undo();
          return;
        }
        if (key === 'y' || (key === 'z' && e.shiftKey)) {
          e.preventDefault();
          redo();
          return;
        }
      }

      if (!inInput && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'g') {
        toggleGrayscale();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <>
      <header
        className="h-12 px-4 flex items-center justify-between border-b z-40 shrink-0"
        style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
      >
        {/* Brand */}
        <div className="flex items-center gap-2.5">
          <div
            className="w-7 h-7 rounded-xl flex items-center justify-center text-white shadow-sm"
            style={{ background: 'var(--accent)' }}
          >
            <Sparkles size={14} />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-bold tracking-tight text-sm">Sparkie</span>
            <span
              className="text-[11px] px-2 py-0.5 rounded-full hidden sm:inline-block font-medium"
              style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              made by an artist; for artists
            </span>
          </div>
        </div>

        {/* Center Workspace Tabs: Folders | Canvas | Browser */}
        <div
          className="flex items-center gap-1 p-1 rounded-xl border"
          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          {TABS.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className="px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-all"
                style={{
                  background: active ? 'var(--accent)' : 'transparent',
                  color: active ? '#FFFFFF' : 'var(--text-muted)',
                }}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Right Utilities */}
        <div className="flex items-center gap-1.5">
          {activeTab === 'canvas' && (
            <button
              type="button"
              onClick={toggleLayersPanel}
              className="px-2.5 py-1.5 rounded-xl text-xs font-medium border flex items-center gap-1.5 transition-all hover:opacity-85"
              style={{
                background: layersVisible ? 'var(--accent-soft)' : 'var(--bg-surface)',
                borderColor: layersVisible ? 'var(--accent)' : 'var(--border-subtle)',
                color: layersVisible ? 'var(--accent)' : 'var(--text-main)',
              }}
              title="Toggle Layers Panel (Tab hides all panels)"
            >
              <Layers size={13} />
              <span className="hidden lg:inline">Layers</span>
            </button>
          )}
          <div
            className="flex items-center rounded-xl border p-0.5"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <button
              type="button"
              onClick={undo}
              disabled={!canUndo}
              className="p-1.5 rounded-lg transition-opacity disabled:opacity-30 hover:opacity-80"
              style={{ color: 'var(--text-main)' }}
              title="Undo (Ctrl+Z)"
            >
              <Undo2 size={13} />
            </button>
            <button
              type="button"
              onClick={redo}
              disabled={!canRedo}
              className="p-1.5 rounded-lg transition-opacity disabled:opacity-30 hover:opacity-80"
              style={{ color: 'var(--text-main)' }}
              title="Redo (Ctrl+Y / Ctrl+Shift+Z)"
            >
              <Redo2 size={13} />
            </button>
          </div>

          <button
            type="button"
            onClick={handleTogglePin}
            className="px-2.5 py-1.5 rounded-xl text-xs font-medium border flex items-center gap-1.5 transition-all hover:opacity-85"
            style={{
              background: alwaysOnTop ? 'var(--accent-soft)' : 'var(--bg-surface)',
              borderColor: alwaysOnTop ? 'var(--accent)' : 'var(--border-subtle)',
              color: alwaysOnTop ? 'var(--accent)' : 'var(--text-main)',
            }}
            title="Always on Top (Ctrl+Shift+A)"
          >
            <Pin size={13} />
            <span className="hidden md:inline">Pin On Top</span>
          </button>

          <button
            type="button"
            onClick={toggleGrayscale}
            className="px-2.5 py-1.5 rounded-xl text-xs font-medium border flex items-center gap-1.5 transition-all hover:opacity-85"
            style={{
              background: grayscaleMode ? 'var(--accent-soft)' : 'var(--bg-surface)',
              borderColor: grayscaleMode ? 'var(--accent)' : 'var(--border-subtle)',
              color: grayscaleMode ? 'var(--accent)' : 'var(--text-main)',
            }}
            title="Value Check / Grayscale (G)"
          >
            <Contrast size={13} />
            <span className="hidden sm:inline">Value</span>
          </button>

          <button
            type="button"
            onClick={resetViewport}
            className="px-2.5 py-1.5 rounded-xl text-xs font-mono border flex items-center gap-1 hover:opacity-85"
            style={{
              background: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-muted)',
            }}
            title="Reset Zoom & Pan"
          >
            <span>{Math.round(zoom * 100)}%</span>
            <RotateCcw size={11} />
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="p-2 rounded-xl border flex items-center justify-center transition-all hover:opacity-85"
            style={{
              background: settingsOpen ? 'var(--accent-soft)' : 'var(--bg-surface)',
              borderColor: settingsOpen ? 'var(--accent)' : 'var(--border-subtle)',
              color: settingsOpen ? 'var(--accent)' : 'var(--text-main)',
            }}
            title="Studio Settings (Theme, Stabilization, Grid)"
          >
            <Settings size={14} />
          </button>
        </div>
      </header>

      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </>
  );
};
