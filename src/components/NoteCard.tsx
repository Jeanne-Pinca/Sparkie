import React from 'react';
import { CanvasCard } from './CanvasCard';
import { useCanvasStore } from '../store/useCanvasStore';
import type { NoteItem } from '../types/canvas';

const NOTE_TINTS = ['#FFE8F0', '#FFF6CC', '#E6F5EC', '#ECE6FA', '#FFFFFF'];

export const NoteCard: React.FC<{ item: NoteItem }> = ({ item }) => {
  const updateItem = useCanvasStore((s) => s.updateItem);
  const selectedIds = useCanvasStore((s) => s.selectedIds);
  const isSelected = selectedIds.includes(item.id);

  return (
    <CanvasCard
      item={item}
      minWidth={180}
      minHeight={120}
      style={{
        background: item.bgColor,
        color: '#3D2530',
        borderColor: 'rgba(61, 37, 48, 0.12)',
      }}
    >
      <div className="w-full h-full p-3.5 flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <input
            type="text"
            value={item.title}
            onChange={(e) => updateItem(item.id, { title: e.target.value })}
            placeholder="Note title..."
            className="w-full bg-transparent text-xs font-bold outline-none placeholder:opacity-50"
          />
          {isSelected && (
            <div className="flex items-center gap-1 shrink-0">
              {NOTE_TINTS.map((tint) => (
                <button
                  key={tint}
                  type="button"
                  onClick={() => updateItem(item.id, { bgColor: tint })}
                  className="w-3.5 h-3.5 rounded-full border border-black/15 hover:scale-110 transition-transform"
                  style={{ background: tint }}
                  title="Change note tint"
                />
              ))}
            </div>
          )}
        </div>

        <textarea
          value={item.content}
          onChange={(e) => updateItem(item.id, { content: e.target.value })}
          placeholder="Write your notes, ideas, or critique..."
          className="flex-1 w-full bg-transparent text-xs leading-relaxed resize-none outline-none placeholder:opacity-50"
        />
      </div>
    </CanvasCard>
  );
};
