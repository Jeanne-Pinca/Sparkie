import React from 'react';
import { Save, SlidersHorizontal, Sparkles, Trash2, X } from 'lucide-react';
import { useCanvasStore } from '../store/useCanvasStore';
import type { ThemeName } from '../types/canvas';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
}

const THEME_CARDS: { id: ThemeName; label: string; bg: string; accent: string; ink: string }[] = [
  { id: 'babypink', label: 'Baby Pink', bg: '#FFF5F8', accent: '#E57399', ink: '#3D2530' },
  { id: 'sketchbook', label: 'Sketchbook', bg: '#FAF7F2', accent: '#D96B43', ink: '#2B2623' },
  { id: 'midnight', label: 'Midnight', bg: '#161619', accent: '#F497B6', ink: '#F3F3F6' },
  { id: 'pastel', label: 'Lavender', bg: '#F6F3FB', accent: '#9067E8', ink: '#2E2540' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({ open, onClose }) => {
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

  if (!open) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-[2px] p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl p-5 border shadow-2xl flex flex-col gap-5"
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center"
              style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <SlidersHorizontal size={15} />
            </div>
            <div>
              <h2 className="text-sm font-bold leading-tight">Studio Settings</h2>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Theme, stylus stabilization & canvas preferences
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full border flex items-center justify-center hover:opacity-75"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
          >
            <X size={14} />
          </button>
        </div>

        {/* Theme Picker */}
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

        {/* Drawing & Stylus */}
        <section className="flex flex-col gap-3">
          <span
            className="text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: 'var(--text-muted)' }}
          >
            Brush & Stylus (XP-Pen / Windows Ink)
          </span>

          {/* Stabilization Slider */}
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
            <div className="flex justify-between text-[10px]" style={{ color: 'var(--text-muted)' }}>
              <span>0% Raw / Instant</span>
              <span>50% Balanced</span>
              <span>100% Silky Line-Art</span>
            </div>
          </div>

          {/* Toggles */}
          <div className="flex flex-col gap-2">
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

            {/* Auto-Save Toggle: Every 30 mins (CSP-style, zero lag) vs. Instant */}
            <div
              className="flex items-center justify-between gap-2 p-2.5 rounded-xl border"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div>
                <div className="text-xs font-medium">Auto-Save Interval</div>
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
                  className="px-2 py-1 rounded-md text-[10px] font-semibold"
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
                  className="px-2 py-1 rounded-md text-[10px] font-semibold"
                  style={{
                    background: autoSaveMode === 'instant' ? 'var(--accent)' : 'transparent',
                    color: autoSaveMode === 'instant' ? '#FFFFFF' : 'var(--text-muted)',
                  }}
                >
                  Instant
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Shortcuts Reference */}
        <section
          className="p-3 rounded-2xl border text-[11px] grid grid-cols-2 gap-y-1.5 gap-x-3"
          style={{
            background: 'var(--bg-canvas)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-muted)',
          }}
        >
          <div><b style={{ color: 'var(--text-main)' }}>Space + Drag</b> Pan</div>
          <div><b style={{ color: 'var(--text-main)' }}>[ / ]</b> Brush Size</div>
          <div><b style={{ color: 'var(--text-main)' }}>Ctrl+Z / Y</b> Undo / Redo</div>
          <div><b style={{ color: 'var(--text-main)' }}>G</b> Value Check</div>
          <div><b style={{ color: 'var(--text-main)' }}>Ctrl+Shift+A</b> Pin On Top</div>
          <div><b style={{ color: 'var(--text-main)' }}>Ctrl+V</b> Paste Image</div>
        </section>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              void saveNow(false);
              onClose();
            }}
            className="py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 hover:opacity-85 transition-opacity"
            style={{
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-main)',
              background: 'var(--bg-canvas)',
            }}
          >
            <Save size={13} />
            <span>Save Now (Ctrl+S)</span>
          </button>

          <button
            type="button"
            onClick={() => {
              clearBoard();
              onClose();
            }}
            className="py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 hover:opacity-85 transition-opacity"
            style={{
              borderColor: 'var(--border-subtle)',
              color: 'var(--accent)',
              background: 'var(--accent-soft)',
            }}
          >
            <Trash2 size={13} />
            <span>Clear Board</span>
          </button>
        </div>
      </div>
    </div>
  );
};
