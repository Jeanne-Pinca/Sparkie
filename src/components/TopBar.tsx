import React, { useEffect, useRef, useState } from 'react';
import {
  Columns2,
  Contrast,
  FolderHeart,
  Globe,
  Layers,
  LayoutGrid,
  Minus,
  Pin,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Settings,
  Sparkles,
  Square,
  Undo2,
  X,
} from 'lucide-react';
import { useCanvasStore } from '../store/useCanvasStore';
import { useWorkspaceStore } from '../store/useWorkspaceStore';
import {
  closeMainWindow,
  isTauriRuntime,
  minimizeMainWindow,
  setWindowAlwaysOnTop,
  startDraggingMainWindow,
  toggleMaximizeMainWindow,
} from '../utils/desktop';
import { getDisplayFileName } from '../utils/sparkieFile';
import { SettingsModal } from './SettingsModal';

export const TopBar: React.FC = () => {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [editingTabId, setEditingTabId] = useState<string | null>(null);
  const [tempTabName, setTempTabName] = useState('');
  const [barVisible, setBarVisible] = useState(true);
  const [isHovered, setIsHovered] = useState(false);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inTauri = isTauriRuntime();

  const activeTab = useCanvasStore((s) => s.activeTab);
  const boardTabs = useCanvasStore((s) => s.boardTabs);
  const activeBoardTabId = useCanvasStore((s) => s.activeBoardTabId);
  const isBrowserSplit = useCanvasStore((s) => s.isBrowserSplit);
  const autoHideTitleBar = useCanvasStore((s) => s.autoHideTitleBar);
  const zenMode = useWorkspaceStore((s) => s.zenMode);
  const layersVisible = useWorkspaceStore((s) => s.panels.layers.visible && !s.zenMode);
  const grayscaleMode = useCanvasStore((s) => s.grayscaleMode);
  const alwaysOnTop = useCanvasStore((s) => s.alwaysOnTop);
  const zoom = useCanvasStore((s) => s.viewport.zoom);
  const canUndo = useCanvasStore((s) => s.past.length > 0);
  const canRedo = useCanvasStore((s) => s.future.length > 0);
  const saveToSparkieFile = useCanvasStore((s) => s.saveToSparkieFile);
  const isSaving = useCanvasStore((s) => s.isSaving);
  const boardFilePath = useCanvasStore((s) => s.boardFilePath);

  const setActiveTab = useCanvasStore((s) => s.setActiveTab);
  const closeBoardTab = useCanvasStore((s) => s.closeBoardTab);
  const setActiveBoardTabId = useCanvasStore((s) => s.setActiveBoardTabId);
  const renameBoardTab = useCanvasStore((s) => s.renameBoardTab);
  const toggleBrowserSplit = useCanvasStore((s) => s.toggleBrowserSplit);

  // Focus Mode ALWAYS hides the title bar (with draggable top area); normal canvas respects Auto-Hide setting
  const autoHideEnabled = zenMode || (activeTab === 'canvas' && !isBrowserSplit && autoHideTitleBar);

  useEffect(() => {
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);

    if (!autoHideEnabled || isHovered || editingTabId !== null || settingsOpen) {
      setBarVisible(true);
      return;
    }

    // Hide immediately on entering Focus Mode, or after 3.2s idle on normal canvas
    const delay = zenMode ? 220 : 3200;
    hideTimerRef.current = setTimeout(() => {
      setBarVisible(false);
    }, delay);

    return () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, [autoHideEnabled, zenMode, isHovered, editingTabId, settingsOpen, activeBoardTabId]);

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
    const isEditableTextTarget = (el: HTMLElement | null) => {
      if (!el) return false;
      if (el.tagName === 'TEXTAREA' || el.isContentEditable) return true;
      if (el.tagName === 'INPUT') {
        const type = ((el as HTMLInputElement).type || 'text').toLowerCase();
        return !['range', 'checkbox', 'radio', 'color', 'button', 'submit', 'file'].includes(type);
      }
      return false;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inText = isEditableTextTarget(target);

      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.code === 'KeyA') {
        e.preventDefault();
        void handleTogglePin();
        return;
      }

      if (!inText && (e.ctrlKey || e.metaKey)) {
        // Respect cutout-session undo if InfiniteCanvas already handled Ctrl+Z
        if (e.defaultPrevented) return;
        if (e.code === 'KeyZ' && !e.shiftKey) {
          e.preventDefault();
          undo();
          return;
        }
        if (e.code === 'KeyY' || (e.code === 'KeyZ' && e.shiftKey)) {
          e.preventDefault();
          redo();
          return;
        }
      }

      if (!inText && !e.ctrlKey && !e.metaKey && !e.altKey && e.code === 'KeyG') {
        toggleGrayscale();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const commitTabRename = (id: string) => {
    if (tempTabName.trim()) {
      renameBoardTab(id, tempTabName.trim());
    }
    setEditingTabId(null);
  };

  const isHidden = autoHideEnabled && !barVisible;

  return (
    <>
      {/* Draggable top edge area + iOS-like grabber pill when bar is hidden (works in Focus Mode too!) */}
      {autoHideEnabled && (
        <div
          data-tauri-drag-region
          onMouseDown={(e) => {
            if (!inTauri || e.button !== 0) return;
            const target = e.target as HTMLElement;
            if (target.closest('[data-pill-reveal="true"]')) return;
            if (e.detail === 2) {
              void toggleMaximizeMainWindow();
            } else {
              void startDraggingMainWindow();
            }
          }}
          className={`fixed top-0 left-0 right-0 h-6 z-40 flex items-start justify-center pt-1.5 transition-opacity duration-300 ${
            isHidden ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
          }`}
          title="Drag top edge to move window • Hover pill to show toolbar"
        >
          <div
            data-pill-reveal="true"
            onMouseEnter={() => {
              setIsHovered(true);
              setBarVisible(true);
            }}
            onClick={() => setBarVisible(true)}
            className="w-16 h-1.5 rounded-full backdrop-blur-md shadow-2xs transition-all hover:w-24 hover:opacity-90 cursor-pointer"
            style={{
              background: 'var(--accent)',
              opacity: 0.42,
            }}
          />
        </div>
      )}

      <header
        data-tauri-drag-region
        onMouseDown={(e) => {
          if (!inTauri || e.button !== 0) return;
          const target = e.target as HTMLElement;
          if (target.closest('button, input, a, select, textarea, [data-no-drag="true"]')) {
            return;
          }
          if (e.detail === 2) {
            void toggleMaximizeMainWindow();
          } else {
            void startDraggingMainWindow();
          }
        }}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className={`h-10 px-2.5 flex items-center justify-between border-b z-40 shrink-0 select-none transition-all duration-300 ease-out ${
          autoHideEnabled
            ? `fixed top-0 left-0 right-0 backdrop-blur-md ${
                isHidden
                  ? '-translate-y-full opacity-0 pointer-events-none'
                  : 'translate-y-0 opacity-100 shadow-xs'
              }`
            : 'relative'
        }`}
        style={{
          background: autoHideEnabled ? 'var(--bg-glass)' : 'var(--bg-sidebar)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {/* Left: Sparkie squircle logo + Browser-style Tab Strip */}
        <div
          data-tauri-drag-region
          className="flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden pr-2"
        >
          {/* Sparkie Brand Squircle (Matching user screenshot) */}
          <button
            type="button"
            onClick={() => setActiveTab('canvas')}
            className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-transform active:scale-95 group shadow-xs"
            style={{
              background: 'var(--accent)',
              color: '#FFFFFF',
            }}
            title="Sparkie Studio — made by an artist; for artists"
          >
            <Sparkles size={14} className="group-hover:rotate-12 transition-transform" />
          </button>

          {/* Browser-style Tab Bar */}
          <div
            data-tauri-drag-region
            className="flex items-center min-w-0 flex-1 overflow-x-auto no-scrollbar py-0.5"
          >
            {/* 1. Folders Tab */}
            {(() => {
              const active = activeTab === 'folders';
              return (
                <div className="flex items-center shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveTab('folders')}
                    className={`h-7 px-3 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-all relative ${
                      active ? 'shadow-xs font-semibold' : 'hover:opacity-85'
                    }`}
                    style={{
                      background: active ? 'var(--bg-surface)' : 'transparent',
                      color: active ? 'var(--text-main)' : 'var(--text-muted)',
                      border: active ? '1px solid var(--border-subtle)' : '1px solid transparent',
                    }}
                    title="Folders & Projects Dashboard"
                  >
                    <FolderHeart size={13} style={{ color: active ? 'var(--accent)' : 'inherit' }} />
                    <span className="truncate max-w-[110px]">Folders</span>
                  </button>
                  <div className="h-3 w-[1px] mx-1 opacity-25" style={{ background: 'var(--border-subtle)' }} />
                </div>
              );
            })()}

            {/* 2. Canvas Board Tabs */}
            {boardTabs.map((tab) => {
              const active = activeTab === 'canvas' && activeBoardTabId === tab.id;
              const isEditing = editingTabId === tab.id;

              return (
                <div key={tab.id} className="flex items-center shrink-0">
                  <div
                    data-no-drag="true"
                    onClick={() => setActiveBoardTabId(tab.id)}
                    onDoubleClick={() => {
                      setEditingTabId(tab.id);
                      setTempTabName(tab.name);
                    }}
                    className={`h-7 pl-2.5 pr-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer group relative ${
                      active ? 'shadow-xs font-semibold' : 'hover:opacity-85'
                    }`}
                    style={{
                      background: active ? 'var(--bg-surface)' : 'transparent',
                      color: active ? 'var(--text-main)' : 'var(--text-muted)',
                      border: active ? '1px solid var(--border-subtle)' : '1px solid transparent',
                    }}
                    title={`${tab.name} (Double-click to rename)`}
                  >
                    <div
                      className="w-4 h-4 rounded-full flex items-center justify-center shrink-0 text-[10px]"
                      style={{
                        background: active ? 'var(--accent-soft)' : 'var(--border-subtle)',
                        color: active ? 'var(--accent)' : 'var(--text-muted)',
                      }}
                    >
                      <LayoutGrid size={10} />
                    </div>

                    {isEditing ? (
                      <input
                        autoFocus
                        type="text"
                        value={tempTabName}
                        onChange={(e) => setTempTabName(e.target.value)}
                        onBlur={() => commitTabRename(tab.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitTabRename(tab.id);
                          if (e.key === 'Escape') setEditingTabId(null);
                        }}
                        className="w-24 text-xs bg-transparent outline-none border-b font-medium"
                        style={{
                          color: 'var(--text-main)',
                          borderColor: 'var(--accent)',
                        }}
                      />
                    ) : (
                      <span className="truncate max-w-[130px]">{tab.name}</span>
                    )}

                    {boardTabs.length > 1 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          closeBoardTab(tab.id);
                        }}
                        className="w-4 h-4 rounded-md flex items-center justify-center opacity-0 group-hover:opacity-70 hover:opacity-100 hover:bg-black/5 transition-opacity"
                        title="Close tab"
                      >
                        <X size={10} />
                      </button>
                    )}
                  </div>

                  <div className="h-3 w-[1px] mx-1 opacity-25" style={{ background: 'var(--border-subtle)' }} />
                </div>
              );
            })}

            {/* 3. Reference Browser Tab */}
            {(() => {
              const active = activeTab === 'browser';
              return (
                <div className="flex items-center shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveTab('browser')}
                    className={`h-7 px-3 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-all relative ${
                      active ? 'shadow-xs font-semibold' : 'hover:opacity-85'
                    }`}
                    style={{
                      background: active ? 'var(--bg-surface)' : 'transparent',
                      color: active ? 'var(--text-main)' : 'var(--text-muted)',
                      border: active ? '1px solid var(--border-subtle)' : '1px solid transparent',
                    }}
                    title="Artist Reference Browser"
                  >
                    <Globe size={13} style={{ color: active ? 'var(--accent)' : 'inherit' }} />
                    <span className="truncate max-w-[120px]">Reference Browser</span>
                    {isBrowserSplit && (
                      <span
                        className="text-[9px] px-1 rounded-sm uppercase tracking-wider font-bold"
                        style={{ background: 'var(--accent)', color: '#FFFFFF' }}
                      >
                        Split
                      </span>
                    )}
                  </button>
                  <div className="h-3 w-[1px] mx-1 opacity-25" style={{ background: 'var(--border-subtle)' }} />
                </div>
              );
            })()}

            {/* Plus Button to Open New Tab Chooser Page */}
            <button
              type="button"
              onClick={() => setActiveTab('newtab')}
              className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 transition-all ml-0.5 ${
                activeTab === 'newtab'
                  ? 'opacity-100 shadow-2xs'
                  : 'hover:opacity-100 opacity-65'
              }`}
              style={{
                background: activeTab === 'newtab' ? 'var(--accent-soft)' : 'transparent',
                color: activeTab === 'newtab' ? 'var(--accent)' : 'var(--text-muted)',
              }}
              title="New Tab (New Canvas or New View)"
            >
              <Plus size={13} />
            </button>
          </div>
        </div>

        {/* Right Utilities Bar */}
        <div className="flex items-center gap-1 shrink-0">
          {/* Split Screen ◫ Toggle */}
          <button
            type="button"
            onClick={toggleBrowserSplit}
            className={`px-2 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition-all hover:opacity-90 ${
              isBrowserSplit ? 'shadow-xs font-semibold' : ''
            }`}
            style={{
              background: isBrowserSplit ? 'var(--accent-soft)' : 'var(--bg-surface)',
              borderColor: isBrowserSplit ? 'var(--accent)' : 'var(--border-subtle)',
              color: isBrowserSplit ? 'var(--accent)' : 'var(--text-main)',
            }}
            title={
              isBrowserSplit
                ? 'Exit Split-Screen (Show Canvas full-width)'
                : 'Split-Screen Reference Browser (Canvas + Browser side-by-side)'
            }
          >
            <Columns2 size={13} />
            <span className="hidden md:inline">Split Screen</span>
          </button>

          {activeTab === 'canvas' && (
            <button
              type="button"
              onClick={toggleLayersPanel}
              className="px-2 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition-all hover:opacity-85"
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
            className="flex items-center rounded-lg border p-0.5"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <button
              type="button"
              onClick={undo}
              disabled={!canUndo}
              className="p-1 rounded-md transition-opacity disabled:opacity-30 hover:opacity-80"
              style={{ color: 'var(--text-main)' }}
              title="Undo (Ctrl+Z)"
            >
              <Undo2 size={13} />
            </button>
            <button
              type="button"
              onClick={redo}
              disabled={!canRedo}
              className="p-1 rounded-md transition-opacity disabled:opacity-30 hover:opacity-80"
              style={{ color: 'var(--text-main)' }}
              title="Redo (Ctrl+Y / Ctrl+Shift+Z)"
            >
              <Redo2 size={13} />
            </button>
          </div>

          {/* Quick Save / Export Project Button */}
          <button
            type="button"
            onClick={() => void saveToSparkieFile(false)}
            onContextMenu={(e) => {
              e.preventDefault();
              void saveToSparkieFile(true);
            }}
            className="px-2 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition-all hover:opacity-85"
            style={{
              background: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-main)',
            }}
            title={
              boardFilePath
                ? `Save to ${getDisplayFileName(boardFilePath)} (Ctrl+S, Right-click or Ctrl+Shift+S for Save As)`
                : 'Save as .sparkie project (Ctrl+S)'
            }
          >
            <Save size={13} style={{ color: 'var(--accent)' }} />
            <span className="hidden md:inline">{isSaving ? 'Saving...' : 'Save'}</span>
          </button>

          <button
            type="button"
            onClick={handleTogglePin}
            className="px-2 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition-all hover:opacity-85"
            style={{
              background: alwaysOnTop ? 'var(--accent-soft)' : 'var(--bg-surface)',
              borderColor: alwaysOnTop ? 'var(--accent)' : 'var(--border-subtle)',
              color: alwaysOnTop ? 'var(--accent)' : 'var(--text-main)',
            }}
            title="Always on Top (Ctrl+Shift+A)"
          >
            <Pin size={13} />
            <span className="hidden md:inline">Pin</span>
          </button>

          <button
            type="button"
            onClick={toggleGrayscale}
            className="px-2 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition-all hover:opacity-85"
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
            className="px-2 py-1.5 rounded-lg text-xs font-mono border flex items-center gap-1 hover:opacity-85"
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
            className="p-1.5 rounded-lg border flex items-center justify-center transition-all hover:opacity-85"
            style={{
              background: settingsOpen ? 'var(--accent-soft)' : 'var(--bg-surface)',
              borderColor: settingsOpen ? 'var(--accent)' : 'var(--border-subtle)',
              color: settingsOpen ? 'var(--accent)' : 'var(--text-main)',
            }}
            title="Studio Settings (Theme, Stabilization, Grid)"
          >
            <Settings size={14} />
          </button>

          {/* Minimal Borderless Window Controls (Desktop Tauri App) */}
          {inTauri && (
            <div
              className="flex items-center gap-0.5 ml-1 pl-1.5 border-l"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <button
                type="button"
                onClick={() => void minimizeMainWindow()}
                className="w-6 h-6 rounded-md flex items-center justify-center opacity-65 hover:opacity-100 hover:bg-black/5 transition-all"
                style={{ color: 'var(--text-main)' }}
                title="Minimize"
              >
                <Minus size={12} />
              </button>
              <button
                type="button"
                onClick={() => void toggleMaximizeMainWindow()}
                className="w-6 h-6 rounded-md flex items-center justify-center opacity-65 hover:opacity-100 hover:bg-black/5 transition-all"
                style={{ color: 'var(--text-main)' }}
                title="Maximize / Restore"
              >
                <Square size={10} />
              </button>
              <button
                type="button"
                onClick={() => void closeMainWindow()}
                className="w-6 h-6 rounded-md flex items-center justify-center opacity-65 hover:opacity-100 hover:bg-red-500 hover:text-white transition-all"
                style={{ color: 'var(--text-main)' }}
                title="Close Sparkie"
              >
                <X size={12} />
              </button>
            </div>
          )}
        </div>
      </header>

      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </>
  );
};
