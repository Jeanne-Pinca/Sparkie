import React from 'react';
import { FlipHorizontal2, Info } from 'lucide-react';
import { CanvasCard } from './CanvasCard';
import { useCanvasStore } from '../store/useCanvasStore';
import type { ImageItem } from '../types/canvas';

export const ImageCard: React.FC<{ item: ImageItem }> = ({ item }) => {
  const selectedIds = useCanvasStore((s) => s.selectedIds);
  const updateItem = useCanvasStore((s) => s.updateItem);
  const isSelected = selectedIds.includes(item.id);
  const showDetails = Boolean(item.showDetails);

  return (
    <CanvasCard
      item={item}
      minWidth={100}
      minHeight={80}
      keepAspect
      style={
        showDetails
          ? undefined
          : {
              background: 'transparent',
              border: 'none',
            }
      }
    >
      <div
        className={`w-full h-full flex flex-col overflow-hidden rounded-2xl ${
          showDetails ? 'p-1.5' : ''
        }`}
      >
        <div
          className={`relative flex-1 overflow-hidden bg-black/5 ${
            showDetails ? 'rounded-xl' : 'rounded-2xl'
          }`}
        >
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
            <div className="absolute top-2 left-2 flex items-center gap-1 z-30">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  updateItem(item.id, { flippedX: !item.flippedX });
                }}
                className="px-2 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1 bg-black/55 text-white backdrop-blur-sm hover:bg-black/75"
                title="Flip Horizontal"
              >
                <FlipHorizontal2 size={12} />
                <span>Flip</span>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  updateItem(item.id, { showDetails: !showDetails });
                }}
                className="px-2 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1 backdrop-blur-sm transition-colors"
                style={{
                  background: showDetails ? 'var(--accent)' : 'rgba(0,0,0,0.55)',
                  color: '#FFFFFF',
                }}
                title="Toggle file name & pixel dimensions"
              >
                <Info size={12} />
                <span>Details</span>
              </button>
            </div>
          )}
        </div>

        {showDetails && (
          <div className="pt-1.5 px-1 flex items-center justify-between gap-2 shrink-0">
            <span className="text-[11px] font-medium truncate" style={{ color: 'var(--text-main)' }}>
              {item.name}
            </span>
            <span className="text-[10px] shrink-0" style={{ color: 'var(--text-muted)' }}>
              {Math.round(item.width)}×{Math.round(item.height)}
            </span>
          </div>
        )}
      </div>
    </CanvasCard>
  );
};
