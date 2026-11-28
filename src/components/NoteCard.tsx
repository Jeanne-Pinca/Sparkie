import React from 'react';
import { Sparkles } from 'lucide-react';
import { CanvasCard } from './CanvasCard';
import { useCanvasStore } from '../store/useCanvasStore';
import type { NoteItem } from '../types/canvas';

const NOTE_THEMES = [
  { bg: '#FFF0F5', header: '#FFD9E8', accent: '#D85A87', border: 'rgba(216, 90, 135, 0.22)', label: 'Strawberry Milk' },
  { bg: '#FFF9DE', header: '#FFEBA8', accent: '#B88424', border: 'rgba(184, 132, 36, 0.22)', label: 'Buttercream' },
  { bg: '#ECF9F1', header: '#CBEFD9', accent: '#2D8659', border: 'rgba(45, 134, 89, 0.22)', label: 'Matcha Mint' },
  { bg: '#F3EEFC', header: '#DFD2FA', accent: '#7650C8', border: 'rgba(118, 80, 200, 0.22)', label: 'Lavender Mist' },
  { bg: '#FFFFFF', header: '#F7EEF2', accent: '#8A6374', border: 'rgba(61, 37, 48, 0.14)', label: 'Crisp Paper' },
];

export const NoteCard: React.FC<{ item: NoteItem }> = ({ item }) => {
  const updateItem = useCanvasStore((s) => s.updateItem);
  const selectedIds = useCanvasStore((s) => s.selectedIds);
  const isSelected = selectedIds.includes(item.id);

  const theme =
    NOTE_THEMES.find((t) => t.bg.toLowerCase() === (item.bgColor || '').toLowerCase()) ??
    NOTE_THEMES[0];

  const wordCount = item.content.trim() ? item.content.trim().split(/\s+/).length : 0;

  return (
    <CanvasCard
      item={item}
      minWidth={200}
      minHeight={145}
      style={{
        background: theme.bg,
        color: '#3D2530',
        borderColor: theme.border,
        boxShadow: '0 10px 28px rgba(61, 37, 48, 0.08)',
      }}
    >
      <div className="w-full h-full flex flex-col overflow-hidden rounded-2xl">
        {/* Cute Pastel Washi-Style Stationery Header */}
        <div
          className="px-3.5 py-2 flex items-center justify-between gap-2 border-b shrink-0"
          style={{
            background: theme.header,
            borderColor: theme.border,
          }}
        >
          <div className="flex items-center gap-1.5 flex-1 min-w-0">
            <Sparkles size={11} className="shrink-0 opacity-80" style={{ color: theme.accent }} />
            <input
              type="text"
              value={item.title}
              onChange={(e) => updateItem(item.id, { title: e.target.value })}
              placeholder="Note title..."
              className="w-full bg-transparent text-[12px] font-bold tracking-tight outline-none placeholder:opacity-45"
              style={{ color: '#3D2530' }}
            />
          </div>

          {isSelected && (
            <div className="flex items-center gap-1 shrink-0">
              {NOTE_THEMES.map((t) => {
                const active = t.bg === theme.bg;
                return (
                  <button
                    key={t.bg}
                    type="button"
                    onClick={() => updateItem(item.id, { bgColor: t.bg })}
                    className="w-3.5 h-3.5 rounded-full transition-transform hover:scale-115"
                    style={{
                      background: t.header,
                      boxShadow: active
                        ? `0 0 0 1.5px #FFFFFF, 0 0 0 3px ${t.accent}`
                        : 'inset 0 0 0 1px rgba(61, 37, 48, 0.18)',
                    }}
                    title={t.label}
                  />
                );
              })}
            </div>
          )}
        </div>

        {/* Ruled Pastel Stationery Body */}
        <div
          className="flex-1 min-h-0 px-3.5 py-2.5 flex flex-col"
          style={{
            backgroundImage: `repeating-linear-gradient(to bottom, transparent, transparent 21px, ${theme.border} 21px, ${theme.border} 22px)`,
            backgroundPosition: '0 8px',
          }}
        >
          <textarea
            value={item.content}
            onChange={(e) => updateItem(item.id, { content: e.target.value })}
            placeholder="Write your notes, ideas, or critique..."
            className="flex-1 w-full bg-transparent text-[12px] leading-[22px] resize-none outline-none placeholder:opacity-40"
            style={{ color: '#3D2530' }}
          />
        </div>

        {/* Subtle Stationery Footer */}
        <div
          className="px-3.5 py-1 flex items-center justify-between text-[9px] font-medium shrink-0"
          style={{ color: theme.accent, opacity: 0.7 }}
        >
          <span>✦ Sparkie Note</span>
          <span className="font-mono">{wordCount} {wordCount === 1 ? 'word' : 'words'}</span>
        </div>
      </div>
    </CanvasCard>
  );
};
