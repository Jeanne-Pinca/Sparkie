import React, { useEffect, useRef, useState } from 'react';
import { useCanvasStore } from '../store/useCanvasStore';

const MIN_SIZE = 1;
const MAX_SIZE = 300;

/**
 * Procreate-style floating vertical brush size slider on the right edge.
 * Drag vertically to resize, with a live circular brush preview bubble + [ / ] shortcuts.
 */
export const BrushSizeSlider: React.FC = () => {
  const trackRef = useRef<HTMLDivElement>(null);
  const brushSize = useCanvasStore((s) => s.brushSize);
  const brushColor = useCanvasStore((s) => s.brushColor);
  const tool = useCanvasStore((s) => s.tool);
  const setBrushSize = useCanvasStore((s) => s.setBrushSize);

  const [dragging, setDragging] = useState(false);

  const isBrushActive =
    tool === 'fountain' ||
    tool === 'highlighter' ||
    tool === 'dotted' ||
    tool === 'pencil' ||
    tool === 'soft';

  const updateFromClientY = (clientY: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect) return;
    // Top = MAX_SIZE, Bottom = MIN_SIZE (Procreate orientation)
    const ratio = 1 - Math.min(1, Math.max(0, (clientY - rect.top) / rect.height));
    const next = Math.round(MIN_SIZE + ratio * (MAX_SIZE - MIN_SIZE));
    setBrushSize(next);
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    setDragging(true);
    updateFromClientY(e.clientY);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragging) return;
    e.stopPropagation();
    updateFromClientY(e.clientY);
  };

  const handlePointerUp = () => {
    setDragging(false);
  };

  // Classic artist shortcuts: [ and ] to shrink/grow brush
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;
      if (e.key === '[') {
        setBrushSize(Math.max(MIN_SIZE, useCanvasStore.getState().brushSize - 2));
      } else if (e.key === ']') {
        setBrushSize(Math.min(MAX_SIZE, useCanvasStore.getState().brushSize + 2));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setBrushSize]);

  const percent = ((brushSize - MIN_SIZE) / (MAX_SIZE - MIN_SIZE)) * 100;

  return (
    <div
      className={`fixed left-4 top-1/2 -translate-y-1/2 z-40 flex items-center gap-3 select-none transition-opacity duration-200 ${
        isBrushActive || dragging ? 'opacity-100' : 'opacity-65 hover:opacity-100'
      }`}
    >
      {/* Vertical Slider Pill */}
      <div
        className="glass-panel rounded-full py-3 px-2 flex flex-col items-center gap-2.5"
        title="Brush Size (drag or press [ / ])"
      >
        {/* Top big-dot indicator */}
        <span
          className="w-2.5 h-2.5 rounded-full shrink-0"
          style={{ background: 'var(--accent)', opacity: 0.8 }}
        />

        {/* Interactive Vertical Track */}
        <div
          ref={trackRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="relative w-5 h-44 flex items-center justify-center cursor-ns-resize touch-none"
        >
          {/* Background Rail */}
          <div
            className="w-2 h-full rounded-full overflow-hidden relative"
            style={{ background: 'var(--accent-soft)' }}
          >
            {/* Filled Level (from bottom up) */}
            <div
              className="absolute bottom-0 inset-x-0 rounded-full"
              style={{
                height: `${percent}%`,
                background: 'var(--accent)',
              }}
            />
          </div>

          {/* Rounded Procreate-like Thumb */}
          <div
            className="absolute left-1/2 -translate-x-1/2 translate-y-1/2 w-5 h-3.5 rounded-full border-2 shadow-md transition-transform"
            style={{
              bottom: `${percent}%`,
              background: 'var(--bg-surface)',
              borderColor: 'var(--accent)',
              transform: dragging ? 'translate(-50%, 50%) scale(1.15)' : 'translate(-50%, 50%)',
            }}
          />
        </div>

        {/* Bottom tiny-dot indicator */}
        <span
          className="w-1.5 h-1.5 rounded-full shrink-0"
          style={{ background: 'var(--text-muted)', opacity: 0.6 }}
        />

        <span
          className="font-mono text-[10px] font-semibold tabular-nums"
          style={{ color: 'var(--text-muted)' }}
        >
          {brushSize}
        </span>
      </div>

      {/* Live Procreate-style Brush Size Preview Bubble while dragging */}
      {dragging && (
        <div
          className="glass-panel rounded-2xl px-3 py-2.5 flex flex-col items-center gap-1.5 shadow-xl pointer-events-none"
          style={{ minWidth: 68 }}
        >
          <div className="w-11 h-11 flex items-center justify-center">
            <span
              className="rounded-full block shadow-sm transition-all duration-75"
              style={{
                width: Math.max(4, brushSize),
                height: Math.max(4, brushSize),
                background: brushColor,
              }}
            />
          </div>
          <span className="font-mono text-[11px] font-bold" style={{ color: 'var(--text-main)' }}>
            {brushSize}px
          </span>
        </div>
      )}
    </div>
  );
};
