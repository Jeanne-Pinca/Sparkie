import React, { useEffect, useRef } from 'react';
import { Bold, GripHorizontal } from 'lucide-react';
import { CanvasCard } from './CanvasCard';
import { useCanvasStore } from '../store/useCanvasStore';
import type { TextItem } from '../types/canvas';

const FONT_SIZES = [
  { label: 'S', size: 14 },
  { label: 'M', size: 20 },
  { label: 'L', size: 28 },
  { label: 'XL', size: 38 },
];

/**
 * Clean, frameless floating canvas text (like FigJam / Milanote headings & annotations).
 * Completely transparent when unselected; shows a compact format bar & drag grip when selected.
 */
export const TextCard: React.FC<{ item: TextItem }> = ({ item }) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const selectedIds = useCanvasStore((s) => s.selectedIds);
  const updateItem = useCanvasStore((s) => s.updateItem);
  const isSelected = selectedIds.includes(item.id);

  // Auto-focus newly created empty text items (unless user placed it with stylus while pen-to-type is off)
  useEffect(() => {
    if (isSelected && item.content === '') {
      textareaRef.current?.focus();
    }
  }, [isSelected, item.content]);

  return (
    <CanvasCard
      item={item}
      minWidth={90}
      minHeight={42}
      style={{
        background: 'transparent',
        border: 'none',
        boxShadow: 'none',
      }}
    >
      <div className="relative w-full h-full flex flex-col">
        {/* Compact Floating Format Bar when selected */}
        {isSelected && (
          <div
            className="absolute -top-9 left-0 flex items-center gap-1 px-1.5 py-1 rounded-xl border shadow-md z-30"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div
              className="px-1 cursor-grab active:cursor-grabbing flex items-center"
              style={{ color: 'var(--text-muted)' }}
              title="Drag to move text"
            >
              <GripHorizontal size={13} />
            </div>

            <div className="w-px h-3.5" style={{ background: 'var(--border-subtle)' }} />

            {FONT_SIZES.map((fs) => (
              <button
                key={fs.label}
                type="button"
                onClick={() => updateItem(item.id, { fontSize: fs.size })}
                className="px-1.5 py-0.5 rounded-md text-[10px] font-bold transition-colors"
                style={{
                  background: item.fontSize === fs.size ? 'var(--accent-soft)' : 'transparent',
                  color: item.fontSize === fs.size ? 'var(--accent)' : 'var(--text-muted)',
                }}
              >
                {fs.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => updateItem(item.id, { bold: !item.bold })}
              className="p-1 rounded-md transition-colors"
              style={{
                background: item.bold ? 'var(--accent-soft)' : 'transparent',
                color: item.bold ? 'var(--accent)' : 'var(--text-muted)',
              }}
              title="Bold"
            >
              <Bold size={11} />
            </button>

            <label
              className="relative w-4 h-4 rounded-full border border-black/15 overflow-hidden cursor-pointer shrink-0 ml-0.5"
              title="Text color"
            >
              <input
                type="color"
                value={item.color}
                onChange={(e) => updateItem(item.id, { color: e.target.value })}
                className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
              />
              <span className="block w-full h-full" style={{ background: item.color }} />
            </label>
          </div>
        )}

        <textarea
          ref={textareaRef}
          value={item.content}
          onChange={(e) => updateItem(item.id, { content: e.target.value })}
          placeholder="Type text..."
          className="w-full h-full bg-transparent outline-none resize-none leading-snug px-1.5 py-1 placeholder:opacity-45"
          style={{
            fontSize: `${item.fontSize}px`,
            fontWeight: item.bold ? 700 : 500,
            color: item.color,
          }}
        />
      </div>
    </CanvasCard>
  );
};
