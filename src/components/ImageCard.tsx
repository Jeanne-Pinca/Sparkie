import React from 'react';
import { FlipHorizontal2 } from 'lucide-react';
import { CanvasCard } from './CanvasCard';
import { useCanvasStore } from '../store/useCanvasStore';
import type { ImageItem } from '../types/canvas';

export const ImageCard: React.FC<{ item: ImageItem }> = ({ item }) => {
  const selectedIds = useCanvasStore((s) => s.selectedIds);
  const updateItem = useCanvasStore((s) => s.updateItem);
  const isSelected = selectedIds.includes(item.id);

  return (
    <CanvasCard item={item} minWidth={120} minHeight={100} keepAspect>
      <div className="w-full h-full p-1.5 flex flex-col overflow-hidden rounded-2xl">
        <div className="relative flex-1 rounded-xl overflow-hidden bg-black/5">
          <img
            src={item.src}
            alt={item.name}
            draggable={false}
            className="art-visual w-full h-full object-cover pointer-events-none select-none"
            style={{
              transform: item.flippedX ? 'scaleX(-1)' : 'none',
              opacity: item.opacity ?? 1,
            }}
          />

          {isSelected && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                updateItem(item.id, { flippedX: !item.flippedX });
              }}
              className="absolute top-2 left-2 px-2 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1 bg-black/55 text-white backdrop-blur-sm hover:bg-black/75"
              title="Flip Horizontal"
            >
              <FlipHorizontal2 size={12} />
              <span>Flip</span>
            </button>
          )}
        </div>
        <div className="pt-1.5 px-1 flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium truncate" style={{ color: 'var(--text-main)' }}>
            {item.name}
          </span>
          <span className="text-[10px] shrink-0" style={{ color: 'var(--text-muted)' }}>
            {Math.round(item.width)}×{Math.round(item.height)}
          </span>
        </div>
      </div>
    </CanvasCard>
  );
};
