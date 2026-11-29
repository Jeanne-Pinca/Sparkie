import React from 'react';
import { Copy } from 'lucide-react';
import { CanvasCard } from './CanvasCard';
import { useCanvasStore } from '../store/useCanvasStore';
import { getColorName } from '../utils/colorNames';
import type { PaletteItem, SwatchItem } from '../types/canvas';

/**
 * Milanote / Pantone-style standalone color chip card.
 * Drag out of a PaletteCard to create, or drag back onto any PaletteCard to dock it back in!
 */
export const SwatchCard: React.FC<{ item: SwatchItem }> = ({ item }) => {
  const updateItem = useCanvasStore((s) => s.updateItem);
  const setDockTargetPaletteId = useCanvasStore((s) => s.setDockTargetPaletteId);
  const dockSwatchIntoPalette = useCanvasStore((s) => s.dockSwatchIntoPalette);
  const showToast = useCanvasStore((s) => s.showToast);

  const findOverlappingPalette = (x: number, y: number): PaletteItem | undefined => {
    const cx = x + item.width / 2;
    const cy = y + item.height / 2;
    const allItems = useCanvasStore.getState().items;
    return allItems.find(
      (it): it is PaletteItem =>
        it.type === 'palette' &&
        cx >= it.x - 42 &&
        cx <= it.x + it.width + 42 &&
        cy >= it.y - 36 &&
        cy <= it.y + it.height + 36
    );
  };

  const computeInsertIndex = (palette: PaletteItem, cy: number): number => {
    const listTop = palette.y + 66;
    const rowH = 44;
    const raw = Math.round((cy - listTop) / rowH);
    return Math.max(0, Math.min(palette.swatches.length, raw));
  };

  const handleDragMove = (x: number, y: number) => {
    const hit = findOverlappingPalette(x, y);
    if (hit) {
      const cx = x + item.width / 2;
      const cy = y + item.height / 2;
      const idx = computeInsertIndex(hit, cy);
      setDockTargetPaletteId(hit.id, idx, {
        paletteId: hit.id,
        swatchHex: item.hex,
        worldX: cx,
        worldY: cy,
      });
    } else if (useCanvasStore.getState().dockTargetPaletteId) {
      setDockTargetPaletteId(null, null, null);
    }
  };

  const handleDragEnd = (x: number, y: number) => {
    const hit = findOverlappingPalette(x, y);
    if (hit) {
      const cy = y + item.height / 2;
      const idx = computeInsertIndex(hit, cy);
      dockSwatchIntoPalette(item.id, hit.id, idx);
    } else {
      setDockTargetPaletteId(null, null, null);
    }
  };

  const copyHex = () => {
    navigator.clipboard?.writeText(item.hex).catch(() => {});
    showToast(`Copied ${item.hex}`);
  };

  return (
    <CanvasCard
      item={item}
      minWidth={104}
      minHeight={132}
      onCardDragMove={handleDragMove}
      onCardDragEnd={handleDragEnd}
    >
      <div className="w-full h-full flex flex-col overflow-hidden rounded-2xl">
        {/* Big Pantone Color Block */}
        <div
          className="relative flex-1 w-full art-visual"
          style={{ background: item.hex }}
        >
          <label
            className="absolute bottom-2 right-2 w-6 h-6 rounded-full bg-white/80 backdrop-blur-sm border border-black/15 shadow-sm flex items-center justify-center cursor-pointer opacity-0 hover:opacity-100 transition-opacity"
            title="Change color"
          >
            <input
              type="color"
              value={item.hex}
              onChange={(e) => {
                const nextHex = e.target.value.toUpperCase();
                updateItem(item.id, { hex: nextHex, label: getColorName(nextHex) });
              }}
              className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
            />
            <span className="w-3 h-3 rounded-full border border-black/20" style={{ background: item.hex }} />
          </label>
        </div>

        {/* Clean Pantone Footer */}
        <div
          className="px-2.5 py-2 flex flex-col gap-0.5 shrink-0"
          style={{ background: 'var(--bg-surface)' }}
        >
          <button
            type="button"
            onClick={copyHex}
            className="group flex items-center justify-between gap-1 text-left"
            title="Click to copy hex"
          >
            <span className="font-mono text-xs font-bold tracking-tight" style={{ color: 'var(--text-main)' }}>
              {item.hex}
            </span>
            <Copy
              size={11}
              className="opacity-0 group-hover:opacity-70 transition-opacity shrink-0"
              style={{ color: 'var(--text-muted)' }}
            />
          </button>
          <input
            type="text"
            value={item.label}
            onChange={(e) => updateItem(item.id, { label: e.target.value })}
            placeholder="Color name"
            className="w-full bg-transparent text-[11px] outline-none truncate"
            style={{ color: 'var(--text-muted)' }}
          />
        </div>
      </div>
    </CanvasCard>
  );
};
