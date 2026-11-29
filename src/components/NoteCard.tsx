import React, { useEffect, useRef, useState } from 'react';
import { Palette } from 'lucide-react';
import { CanvasCard } from './CanvasCard';
import { useCanvasStore } from '../store/useCanvasStore';
import type { NoteItem } from '../types/canvas';

const NOTE_TINTS = [
  { bg: '#FFF0F5', label: 'Blush' },
  { bg: '#FFF9DE', label: 'Cream' },
  { bg: '#ECF9F1', label: 'Mint' },
  { bg: '#F3EEFC', label: 'Lavender' },
  { bg: '#FFFFFF', label: 'White' },
];

export const NoteCard: React.FC<{ item: NoteItem }> = ({ item }) => {
  const updateItem = useCanvasStore((s) => s.updateItem);
  const selectedIds = useCanvasStore((s) => s.selectedIds);
  const isSelected = selectedIds.includes(item.id);
  const [colorOpen, setColorOpen] = useState(false);
  const titleRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = titleRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [item.title, item.width]);

  return (
    <CanvasCard
      item={item}
      minWidth={190}
      minHeight={130}
      style={{
        background: item.bgColor || '#FFF0F5',
        color: '#3D2530',
        borderColor: 'rgba(61, 37, 48, 0.1)',
        boxShadow: '0 8px 24px rgba(61, 37, 48, 0.07)',
      }}
    >
      <div className="relative w-full h-full p-4 flex flex-col gap-2">
        {/* Compact Color Button Popover tucked cleanly at top-left above card when selected (never blocks title!) */}
        {isSelected && (
          <div
            data-no-drag="true"
            className="absolute -top-9 left-0 flex items-center gap-1 z-50"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setColorOpen((v) => !v)}
              className="h-7 px-2 rounded-full border shadow-md flex items-center gap-1.5 text-[10px] font-semibold hover:opacity-90 transition-opacity"
              style={{
                background: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-main)',
              }}
              title="Change sticky note color"
            >
              <span
                className="w-3 h-3 rounded-full border border-black/15 shrink-0"
                style={{ background: item.bgColor || '#FFF0F5' }}
              />
              <Palette size={11} style={{ color: 'var(--accent)' }} />
            </button>

            {colorOpen && (
              <div
                className="absolute top-8 left-0 flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border shadow-xl z-40"
                style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
              >
                {NOTE_TINTS.map((t) => {
                  const active = (item.bgColor || '#FFF0F5').toLowerCase() === t.bg.toLowerCase();
                  return (
                    <button
                      key={t.bg}
                      type="button"
                      onClick={() => {
                        updateItem(item.id, { bgColor: t.bg });
                        setColorOpen(false);
                      }}
                      className="w-4 h-4 rounded-full transition-transform hover:scale-110"
                      style={{
                        background: t.bg,
                        boxShadow: active
                          ? '0 0 0 1.5px #FFFFFF, 0 0 0 3px var(--accent)'
                          : 'inset 0 0 0 1px rgba(61, 37, 48, 0.2)',
                      }}
                      title={t.label}
                    />
                  );
                })}
                <label
                  className="relative w-4 h-4 rounded-full border border-black/20 overflow-hidden cursor-pointer hover:scale-110 transition-transform"
                  title="Custom tint"
                  style={{ background: 'conic-gradient(#F4A2B8, #FCE38A, #95E1D3, #B8B5FF, #F4A2B8)' }}
                >
                  <input
                    type="color"
                    value={item.bgColor || '#FFF0F5'}
                    onChange={(e) => updateItem(item.id, { bgColor: e.target.value })}
                    className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                  />
                </label>
              </div>
            )}
          </div>
        )}

        <textarea
          ref={titleRef}
          rows={1}
          value={item.title}
          onChange={(e) => updateItem(item.id, { title: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.preventDefault();
          }}
          placeholder="Title..."
          className="w-full bg-transparent text-[13px] font-bold tracking-tight leading-snug outline-none resize-none overflow-hidden break-words shrink-0 placeholder:opacity-40"
          style={{ color: '#3D2530' }}
        />

        <textarea
          value={item.content}
          onChange={(e) => updateItem(item.id, { content: e.target.value })}
          placeholder="Write your notes, ideas, or critique..."
          className="flex-1 w-full bg-transparent text-[12px] leading-relaxed resize-none outline-none placeholder:opacity-35"
          style={{ color: '#3D2530' }}
        />
      </div>
    </CanvasCard>
  );
};
