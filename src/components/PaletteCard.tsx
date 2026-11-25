import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Copy, GripHorizontal, GripVertical, Pipette, Plus, X } from 'lucide-react';
import { CanvasCard } from './CanvasCard';
import { useCanvasStore } from '../store/useCanvasStore';
import type { ColorSwatch, PaletteItem } from '../types/canvas';

interface TearOffGhost {
  swatch: ColorSwatch;
  clientX: number;
  clientY: number;
  startX: number;
  startY: number;
  active: boolean;
}

export const PaletteCard: React.FC<{ item: PaletteItem }> = ({ item }) => {
  const updateItem = useCanvasStore((s) => s.updateItem);
  const addSwatchCard = useCanvasStore((s) => s.addSwatchCard);
  const startEyedropper = useCanvasStore((s) => s.startEyedropper);
  const showToast = useCanvasStore((s) => s.showToast);

  const [ghost, setGhost] = useState<TearOffGhost | null>(null);

  const copyHex = (hex: string) => {
    navigator.clipboard?.writeText(hex).catch(() => {});
    showToast(`Copied ${hex}`);
  };

  const updateSwatch = (swatchId: string, hex: string) => {
    const next = item.swatches.map((sw) =>
      sw.id === swatchId ? { ...sw, hex: hex.toUpperCase() } : sw
    );
    updateItem(item.id, { swatches: next });
  };

  const addSwatch = (hex = '#F4A2B8') => {
    const next = [
      ...item.swatches,
      { id: `${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, hex, label: 'Color' },
    ];
    updateItem(item.id, {
      swatches: next,
      height: Math.max(item.height, 114 + next.length * 44),
    });
  };

  const removeSwatch = (swatchId: string) => {
    if (item.swatches.length <= 1) return;
    updateItem(item.id, {
      swatches: item.swatches.filter((sw) => sw.id !== swatchId),
    });
  };

  // Drag a swatch out of the palette card to spawn a Pantone-style SwatchCard!
  const handleTearStart = (e: React.PointerEvent, swatch: ColorSwatch) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setGhost({
      swatch,
      clientX: e.clientX,
      clientY: e.clientY,
      startX: e.clientX,
      startY: e.clientY,
      active: false,
    });
  };

  const handleTearMove = (e: React.PointerEvent) => {
    if (!ghost) return;
    e.stopPropagation();
    const dist = Math.hypot(e.clientX - ghost.startX, e.clientY - ghost.startY);
    setGhost({
      ...ghost,
      clientX: e.clientX,
      clientY: e.clientY,
      active: ghost.active || dist > 18,
    });
  };

  const handleTearEnd = (e: React.PointerEvent) => {
    if (!ghost) return;
    e.stopPropagation();
    if (ghost.active) {
      const vp = useCanvasStore.getState().viewport;
      // TopBar is 48px (h-12)
      const canvasX = e.clientX;
      const canvasY = e.clientY - 48;
      const wx = (canvasX - vp.x) / vp.zoom - 63;
      const wy = (canvasY - vp.y) / vp.zoom - 82;
      addSwatchCard(ghost.swatch.hex, ghost.swatch.label, wx, wy);
      showToast(`Popped out ${ghost.swatch.hex} Pantone card`);
    }
    setGhost(null);
  };

  return (
    <>
      <CanvasCard item={item} minWidth={225} minHeight={185}>
        <div className="w-full h-full flex flex-col overflow-hidden rounded-2xl">
          {/* Dedicated Top Drag Handle Bar */}
          <div
            className="h-6 px-3 flex items-center justify-center gap-1 border-b shrink-0 cursor-grab active:cursor-grabbing"
            style={{
              background: 'var(--accent-soft)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--accent)',
            }}
            title="Drag here to move palette"
          >
            <GripHorizontal size={14} />
          </div>

          <div className="flex-1 p-3 flex flex-col gap-2 overflow-hidden">
            <div className="flex items-center justify-between gap-2">
              <input
                type="text"
                value={item.title}
                onChange={(e) => updateItem(item.id, { title: e.target.value })}
                className="w-full bg-transparent text-xs font-bold outline-none"
                style={{ color: 'var(--text-main)' }}
              />
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => startEyedropper({ type: 'palette', itemId: item.id })}
                  className="p-1 rounded-lg hover:opacity-80"
                  style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                  title="Screen Eyedropper"
                >
                  <Pipette size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => addSwatch()}
                  className="p-1 rounded-lg hover:opacity-80"
                  style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                  title="Add swatch"
                >
                  <Plus size={13} />
                </button>
              </div>
            </div>

            <div className="flex-1 flex flex-col gap-1.5 overflow-y-auto pr-0.5">
              {item.swatches.map((sw) => (
                <div
                  key={sw.id}
                  className="group flex items-center justify-between gap-1.5 p-1.5 rounded-xl border"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    {/* Tear-out Pantone Grip */}
                    <div
                      data-no-drag="true"
                      onPointerDown={(e) => handleTearStart(e, sw)}
                      onPointerMove={handleTearMove}
                      onPointerUp={handleTearEnd}
                      onPointerCancel={handleTearEnd}
                      className="p-0.5 rounded cursor-grab active:cursor-grabbing opacity-45 group-hover:opacity-100 transition-opacity"
                      style={{ color: 'var(--text-muted)' }}
                      title="Drag out onto canvas as a Pantone card"
                    >
                      <GripVertical size={13} />
                    </div>

                    <label className="relative w-6 h-6 rounded-lg overflow-hidden shrink-0 cursor-pointer border border-black/10 art-visual">
                      <input
                        type="color"
                        value={sw.hex}
                        onChange={(e) => updateSwatch(sw.id, e.target.value)}
                        className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                      />
                      <span className="block w-full h-full" style={{ background: sw.hex }} />
                    </label>
                    <button
                      type="button"
                      onClick={() => copyHex(sw.hex)}
                      className="font-mono text-[11px] flex items-center gap-1 hover:underline"
                      style={{ color: 'var(--text-main)' }}
                      title="Click to copy hex"
                    >
                      <span>{sw.hex}</span>
                      <Copy size={10} className="opacity-0 group-hover:opacity-60 transition-opacity" />
                    </button>
                  </div>

                  {item.swatches.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeSwatch(sw.id)}
                      className="opacity-0 group-hover:opacity-60 hover:!opacity-100 p-0.5"
                      style={{ color: 'var(--text-muted)' }}
                      title="Remove color"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </CanvasCard>

      {/* Floating Pantone Ghost Preview while dragging out (portaled to body so canvas transform doesn't offset it) */}
      {ghost?.active &&
        createPortal(
          <div
            className="fixed z-50 pointer-events-none w-24 h-32 rounded-2xl overflow-hidden shadow-2xl border flex flex-col"
            style={{
              left: ghost.clientX - 48,
              top: ghost.clientY - 64,
              background: 'var(--bg-surface)',
              borderColor: 'var(--accent)',
            }}
          >
            <div className="flex-1 w-full" style={{ background: ghost.swatch.hex }} />
            <div className="px-2 py-1.5 text-[10px] font-mono font-bold" style={{ color: 'var(--text-main)' }}>
              {ghost.swatch.hex}
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
