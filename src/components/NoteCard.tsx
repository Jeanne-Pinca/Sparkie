import React from 'react';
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
      <div className="w-full h-full p-4 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <input
            type="text"
            value={item.title}
            onChange={(e) => updateItem(item.id, { title: e.target.value })}
            placeholder="Title..."
            className="w-full bg-transparent text-[13px] font-bold tracking-tight outline-none placeholder:opacity-40"
            style={{ color: '#3D2530' }}
          />
          {isSelected && (
            <div className="flex items-center gap-1 shrink-0">
              {NOTE_TINTS.map((t) => {
                const active = (item.bgColor || '#FFF0F5').toLowerCase() === t.bg.toLowerCase();
                return (
                  <button
                    key={t.bg}
                    type="button"
                    onClick={() => updateItem(item.id, { bgColor: t.bg })}
                    className="w-3.5 h-3.5 rounded-full transition-transform hover:scale-110"
                    style={{
                      background: t.bg,
                      boxShadow: active
                        ? '0 0 0 1.5px #FFFFFF, 0 0 0 3px var(--accent)'
                        : 'inset 0 0 0 1px rgba(61, 37, 48, 0.16)',
                    }}
                    title={t.label}
                  />
                );
              })}
            </div>
          )}
        </div>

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
