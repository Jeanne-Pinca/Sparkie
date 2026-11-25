import React, { useState } from 'react';
import {
  Check,
  HardDrive,
  LayoutDashboard,
  Palette,
  PenTool,
  Plus,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useCanvasStore } from '../store/useCanvasStore';
import {
  BUILT_IN_PRESETS,
  useWorkspaceStore,
  type PanelId,
} from '../store/useWorkspaceStore';
import { PressureCurveEditor } from './PressureCurveEditor';
import type { ThemeName } from '../types/canvas';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
}

type SettingsCategory = 'workspace' | 'appearance' | 'pen' | 'canvas';

const CATEGORIES: { id: SettingsCategory; label: string; icon: React.ReactNode }[] = [
  { id: 'workspace', label: 'Workspace', icon: <LayoutDashboard size={14} /> },
  { id: 'appearance', label: 'Appearance', icon: <Palette size={14} /> },
  { id: 'pen', label: 'Pen & Brush', icon: <PenTool size={14} /> },
  { id: 'canvas', label: 'Canvas & Save', icon: <HardDrive size={14} /> },
];

const THEME_CARDS: { id: ThemeName; label: string; bg: string; accent: string; ink: string }[] = [
  { id: 'babypink', label: 'Baby Pink', bg: '#FFF5F8', accent: '#E57399', ink: '#3D2530' },
  { id: 'sketchbook', label: 'Sketchbook', bg: '#FAF7F2', accent: '#D96B43', ink: '#2B2623' },
  { id: 'midnight', label: 'Midnight', bg: '#161619', accent: '#F497B6', ink: '#F3F3F6' },
  { id: 'pastel', label: 'Lavender', bg: '#F6F3FB', accent: '#9067E8', ink: '#2E2540' },
];

const PANEL_LIST: { id: PanelId; label: string; desc: string }[] = [
  { id: 'toolbox', label: 'Toolbox', desc: 'Brushes, Lasso, Notes, Palettes & Image import' },
  { id: 'toolProperty', label: 'Tool Property', desc: 'Brush size, opacity, hardness & stabilization' },
  { id: 'colorStudio', label: 'Color Wheel', desc: 'Always-visible CSP color wheel, flip ovals & presets' },
  { id: 'layers', label: 'Layers', desc: 'CSP drag-to-order layers, folders & opacity' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({ open, onClose }) => {
  const [category, setCategory] = useState<SettingsCategory>('workspace');
  const [presetName, setPresetName] = useState('');

  // Canvas store
  const theme = useCanvasStore((s) => s.theme);
  const stabilization = useCanvasStore((s) => s.stabilization);
  const showDotGrid = useCanvasStore((s) => s.showDotGrid);
  const showBrushCursor = useCanvasStore((s) => s.showBrushCursor);
  const allowPenToType = useCanvasStore((s) => s.allowPenToType);
  const autoSaveMode = useCanvasStore((s) => s.autoSaveMode);

  const setTheme = useCanvasStore((s) => s.setTheme);
  const setStabilization = useCanvasStore((s) => s.setStabilization);
  const toggleDotGrid = useCanvasStore((s) => s.toggleDotGrid);
  const toggleBrushCursor = useCanvasStore((s) => s.toggleBrushCursor);
  const toggleAllowPenToType = useCanvasStore((s) => s.toggleAllowPenToType);
  const setAutoSaveMode = useCanvasStore((s) => s.setAutoSaveMode);
  const saveNow = useCanvasStore((s) => s.saveNow);
  const clearBoard = useCanvasStore((s) => s.clearBoard);
  const showToast = useCanvasStore((s) => s.showToast);

  // Workspace store
  const panels = useWorkspaceStore((s) => s.panels);
  const activePresetId = useWorkspaceStore((s) => s.activePresetId);
  const customPresets = useWorkspaceStore((s) => s.customPresets);
  const togglePanelVisible = useWorkspaceStore((s) => s.togglePanelVisible);
  const applyPreset = useWorkspaceStore((s) => s.applyPreset);
  const saveCustomPreset = useWorkspaceStore((s) => s.saveCustomPreset);
  const deleteCustomPreset = useWorkspaceStore((s) => s.deleteCustomPreset);
  const resetWorkspace = useWorkspaceStore((s) => s.resetWorkspace);

  if (!open) return null;

  const handleSavePreset = () => {
    if (!presetName.trim()) return;
    saveCustomPreset(presetName.trim());
    showToast(`Saved workspace "${presetName.trim()}"`);
    setPresetName('');
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-[2px] p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl h-[520px] max-h-[86vh] rounded-3xl border shadow-2xl flex overflow-hidden"
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        {/* Left Category Sidebar */}
        <aside
          className="w-44 shrink-0 border-r p-3 flex flex-col gap-1.5"
          style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2 px-2 py-2 mb-1">
            <div
              className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0"
              style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <SlidersHorizontal size={14} />
            </div>
            <div className="min-w-0">
              <h2 className="text-xs font-bold leading-tight truncate">Studio Settings</h2>
              <p className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                Sparkie Studio
              </p>
            </div>
          </div>

          {CATEGORIES.map((c) => {
            const active = category === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategory(c.id)}
                className="flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold transition-all text-left"
                style={{
                  background: active ? 'var(--accent-soft)' : 'transparent',
                  color: active ? 'var(--accent)' : 'var(--text-main)',
                }}
              >
                {c.icon}
                <span>{c.label}</span>
              </button>
            );
          })}
        </aside>

        {/* Right Content Area */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Header */}
          <div
            className="h-12 px-5 border-b flex items-center justify-between shrink-0"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <h3 className="text-sm font-bold">
              {CATEGORIES.find((c) => c.id === category)?.label}
            </h3>
            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 rounded-full border flex items-center justify-center hover:opacity-75"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
            >
              <X size={14} />
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-4">
            {/* CATEGORY 1: WORKSPACE */}
            {category === 'workspace' && (
              <>
                <section className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span
                      className="text-[11px] font-semibold uppercase tracking-wider"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      Workspace Presets
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        resetWorkspace();
                        showToast('Workspace reset to CSP Studio');
                      }}
                      className="text-[10px] font-semibold flex items-center gap-1 hover:opacity-75"
                      style={{ color: 'var(--accent)' }}
                    >
                      <RotateCcw size={11} />
                      <span>Reset Default</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-2">
                    {[...BUILT_IN_PRESETS, ...customPresets].map((preset) => {
                      const active = activePresetId === preset.id;
                      return (
                        <div
                          key={preset.id}
                          onClick={() => {
                            applyPreset(preset.id);
                            showToast(`Applied "${preset.name}" workspace`);
                          }}
                          className="flex items-center justify-between gap-2 p-2.5 rounded-2xl border cursor-pointer transition-all hover:opacity-90"
                          style={{
                            background: active ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                            borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                          }}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-bold">{preset.name}</span>
                              {active && (
                                <span
                                  className="text-[9px] px-1.5 py-0.5 rounded-full font-bold text-white flex items-center gap-0.5"
                                  style={{ background: 'var(--accent)' }}
                                >
                                  <Check size={9} /> Active
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                              {preset.description}
                            </p>
                          </div>

                          {!preset.builtIn && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                deleteCustomPreset(preset.id);
                              }}
                              className="p-1.5 rounded-lg hover:text-red-500 shrink-0"
                              style={{ color: 'var(--text-muted)' }}
                              title="Delete custom preset"
                            >
                              <Trash2 size={12} />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Save Current Layout as Custom Preset */}
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={presetName}
                      onChange={(e) => setPresetName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSavePreset();
                      }}
                      placeholder="Save current layout as preset..."
                      className="flex-1 px-3 py-1.5 rounded-xl border text-xs outline-none"
                      style={{
                        background: 'var(--bg-canvas)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-main)',
                      }}
                    />
                    <button
                      type="button"
                      onClick={handleSavePreset}
                      disabled={!presetName.trim()}
                      className="px-3 py-1.5 rounded-xl text-xs font-semibold text-white flex items-center gap-1 disabled:opacity-40"
                      style={{ background: 'var(--accent)' }}
                    >
                      <Plus size={12} />
                      <span>Save</span>
                    </button>
                  </div>
                </section>

                {/* Visible Panels Toggles */}
                <section className="flex flex-col gap-2">
                  <span
                    className="text-[11px] font-semibold uppercase tracking-wider"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Visible Panels (Drag headers to Dock or Float • Tab hides all)
                  </span>
                  <div className="flex flex-col gap-1.5">
                    {PANEL_LIST.map((p) => (
                      <label
                        key={p.id}
                        className="flex items-center justify-between p-2.5 rounded-xl border cursor-pointer"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <div>
                          <div className="text-xs font-semibold">{p.label}</div>
                          <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                            {p.desc}
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={panels[p.id].visible}
                          onChange={() => togglePanelVisible(p.id)}
                          className="w-4 h-4 accent-[var(--accent)] shrink-0"
                        />
                      </label>
                    ))}
                  </div>
                </section>
              </>
            )}

            {/* CATEGORY 2: APPEARANCE */}
            {category === 'appearance' && (
              <>
                <section className="flex flex-col gap-2">
                  <span
                    className="text-[11px] font-semibold uppercase tracking-wider"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Studio Theme
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {THEME_CARDS.map((t) => {
                      const active = theme === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setTheme(t.id)}
                          className="flex items-center gap-2.5 p-2.5 rounded-2xl border text-left transition-all hover:scale-[1.01]"
                          style={{
                            background: t.bg,
                            color: t.ink,
                            borderColor: active ? t.accent : 'var(--border-subtle)',
                            boxShadow: active ? `0 0 0 2px ${t.accent}` : 'none',
                          }}
                        >
                          <span
                            className="w-6 h-6 rounded-lg shrink-0 flex items-center justify-center text-white"
                            style={{ background: t.accent }}
                          >
                            {active && <Sparkles size={12} />}
                          </span>
                          <span className="text-xs font-semibold">{t.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </section>

                <section className="flex flex-col gap-2">
                  <span
                    className="text-[11px] font-semibold uppercase tracking-wider"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Canvas Visuals
                  </span>
                  <label
                    className="flex items-center justify-between p-2.5 rounded-xl border cursor-pointer"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <span className="text-xs font-medium">Show Canvas Dot Grid</span>
                    <input
                      type="checkbox"
                      checked={showDotGrid}
                      onChange={toggleDotGrid}
                      className="w-4 h-4 accent-[var(--accent)]"
                    />
                  </label>
                  <label
                    className="flex items-center justify-between p-2.5 rounded-xl border cursor-pointer"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <span className="text-xs font-medium">Exact-Size Circle Brush Cursor</span>
                    <input
                      type="checkbox"
                      checked={showBrushCursor}
                      onChange={toggleBrushCursor}
                      className="w-4 h-4 accent-[var(--accent)]"
                    />
                  </label>
                </section>
              </>
            )}

            {/* CATEGORY 3: PEN & BRUSH */}
            {category === 'pen' && (
              <>
                <section className="flex flex-col gap-3">
                  {/* CSP Pen Pressure Curve */}
                  <div
                    className="p-3 rounded-2xl border flex flex-col gap-2"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold">Pen Pressure Curve (XP-Pen / Stylus)</span>
                      <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        Drag handles to tune
                      </span>
                    </div>
                    <PressureCurveEditor />
                  </div>

                  <div
                    className="p-3 rounded-2xl border flex flex-col gap-2"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold">Stroke Stabilization</span>
                      <span
                        className="font-mono text-[11px] px-2 py-0.5 rounded-full font-semibold"
                        style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                      >
                        {stabilization}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={stabilization}
                      onChange={(e) => setStabilization(Number(e.target.value))}
                      className="w-full accent-[var(--accent)]"
                    />
                    <div
                      className="flex justify-between text-[10px]"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <span>0% Raw / Instant</span>
                      <span>50% Balanced</span>
                      <span>100% Silky Line-Art</span>
                    </div>
                  </div>

                  <label
                    className="flex items-center justify-between p-2.5 rounded-xl border cursor-pointer"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <div>
                      <div className="text-xs font-medium">Allow Pen to Type (Windows Ink)</div>
                      <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        Off by default so stylus taps don&apos;t open handwriting panels
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={allowPenToType}
                      onChange={toggleAllowPenToType}
                      className="w-4 h-4 accent-[var(--accent)] shrink-0"
                    />
                  </label>
                </section>

                {/* Artist Shortcuts Reference */}
                <section
                  className="p-3 rounded-2xl border text-[11px] grid grid-cols-2 gap-y-1.5 gap-x-3"
                  style={{
                    background: 'var(--bg-canvas)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-muted)',
                  }}
                >
                  <div><b style={{ color: 'var(--text-main)' }}>Tab</b> Hide / Show Panels</div>
                  <div><b style={{ color: 'var(--text-main)' }}>Ctrl+G</b> Group Layers</div>
                  <div><b style={{ color: 'var(--text-main)' }}>Ctrl+Alt Drag</b> Brush Size</div>
                  <div><b style={{ color: 'var(--text-main)' }}>Hold Alt</b> Eyedropper</div>
                  <div><b style={{ color: 'var(--text-main)' }}>C / X</b> Transparent / Swap</div>
                  <div><b style={{ color: 'var(--text-main)' }}>Ctrl+D</b> Deselect Lasso</div>
                  <div><b style={{ color: 'var(--text-main)' }}>Space + Drag</b> Pan Canvas</div>
                  <div><b style={{ color: 'var(--text-main)' }}>G</b> Value Check</div>
                </section>
              </>
            )}

            {/* CATEGORY 4: CANVAS & SAVE */}
            {category === 'canvas' && (
              <>
                <div
                  className="flex items-center justify-between gap-2 p-3 rounded-2xl border"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div>
                    <div className="text-xs font-semibold">Auto-Save Interval</div>
                    <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      30 min keeps drawing lag-free (Ctrl+S anytime)
                    </div>
                  </div>
                  <div
                    className="flex items-center rounded-lg p-0.5 border shrink-0"
                    style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                  >
                    <button
                      type="button"
                      onClick={() => setAutoSaveMode('30min')}
                      className="px-2.5 py-1 rounded-md text-[10px] font-semibold"
                      style={{
                        background: autoSaveMode === '30min' ? 'var(--accent)' : 'transparent',
                        color: autoSaveMode === '30min' ? '#FFFFFF' : 'var(--text-muted)',
                      }}
                    >
                      30 min
                    </button>
                    <button
                      type="button"
                      onClick={() => setAutoSaveMode('instant')}
                      className="px-2.5 py-1 rounded-md text-[10px] font-semibold"
                      style={{
                        background: autoSaveMode === 'instant' ? 'var(--accent)' : 'transparent',
                        color: autoSaveMode === 'instant' ? '#FFFFFF' : 'var(--text-muted)',
                      }}
                    >
                      Instant
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      void saveNow(false);
                    }}
                    className="flex-1 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 hover:opacity-85 transition-opacity"
                    style={{
                      background: 'var(--accent-soft)',
                      borderColor: 'var(--accent)',
                      color: 'var(--accent)',
                    }}
                  >
                    <Save size={13} />
                    <span>Save Board Now (Ctrl+S)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      clearBoard();
                      onClose();
                    }}
                    className="px-4 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 text-red-500 hover:bg-red-500/10 transition-colors"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <Trash2 size={13} />
                    <span>Clear Board</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
