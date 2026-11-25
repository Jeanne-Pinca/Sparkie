import React from 'react';
import { Copy } from 'lucide-react';
import { CanvasCard } from './CanvasCard';
import { useCanvasStore } from '../store/useCanvasStore';
import type { SwatchItem } from '../types/canvas';

/**
 * Milanote / Pantone-style standalone color chip card.
 * Created by dragging a swatch out of a PaletteCard onto the canvas.
 */
export const SwatchCard: React.FC<{ item: SwatchItem }> = ({ item }) => {
  const updateItem = useCanvasStore((s) => s.updateItem);
  const showToast = useCanvasStore((s) => s.showToast);

  const copyHex = () => {
    navigator.clipboard?.writeText(item.hex).catch(() => {});
    showToast(`Copied ${item.hex}`);
  };

  return (
    <CanvasCard item={item} minWidth={104} minHeight={132}>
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
              onChange={(e) => updateItem(item.id, { hex: e.target.value.toUpperCase() })}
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
