import React, { useState } from 'react';
import { FlipHorizontal2, Info, Palette, Scissors, Sparkles } from 'lucide-react';
import { CanvasCard } from './CanvasCard';
import { useCanvasStore } from '../store/useCanvasStore';
import { extractDominantColors } from '../utils/imageTools';
import { getColorName } from '../utils/colorNames';
import type { ImageItem } from '../types/canvas';

export const ImageCard: React.FC<{ item: ImageItem }> = ({ item }) => {
  const selectedIds = useCanvasStore((s) => s.selectedIds);
  const updateItem = useCanvasStore((s) => s.updateItem);
  const setTool = useCanvasStore((s) => s.setTool);
  const addPaletteWithSwatches = useCanvasStore((s) => s.addPaletteWithSwatches);
  const showToast = useCanvasStore((s) => s.showToast);
  const setLoadingMessage = useCanvasStore((s) => s.setLoadingMessage);

  const [extracting, setExtracting] = useState(false);

  const isSelected = selectedIds.includes(item.id);
  const showDetails = Boolean(item.showDetails);

  const handleExtractPalette = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (extracting) return;
    setExtracting(true);
    setLoadingMessage('Extracting color palette...');
    try {
      const hexes = await extractDominantColors(item.src, 5);
      if (hexes.length === 0) {
        showToast('Could not extract colors from this image');
        return;
      }
      const cleanName = item.name.replace(/\.[^.]+$/, '');
      addPaletteWithSwatches(
        item.x + item.width + 20,
        item.y,
        `${cleanName} Palette`,
        hexes.map((hex) => ({ hex, label: getColorName(hex) }))
      );
      showToast(`Extracted ${hexes.length} colors from "${cleanName}" ✦`);
    } finally {
      setExtracting(false);
      setLoadingMessage(null);
    }
  };

  return (
    <>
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
                boxShadow: 'none',
                backdropFilter: 'none',
              }
        }
      >
        <div
          className={`w-full h-full flex flex-col rounded-2xl ${
            showDetails
              ? 'p-1.5 overflow-hidden'
              : item.stickerOutline
                ? 'p-2.5 overflow-visible'
                : 'overflow-visible'
          }`}
        >
          <div
            className={`relative flex-1 ${
              showDetails
                ? 'rounded-xl bg-black/5 overflow-hidden'
                : 'rounded-2xl bg-transparent overflow-visible'
            }`}
          >
            <img
              src={item.src}
              alt={item.name}
              draggable={false}
              className="art-visual w-full h-full object-contain pointer-events-none select-none"
              style={{
                transform: item.flippedX ? 'scaleX(-1)' : 'none',
                opacity: item.opacity ?? 1,
                filter: item.stickerOutline
                  ? 'drop-shadow(3px 0 0 #FFFFFF) drop-shadow(-3px 0 0 #FFFFFF) drop-shadow(0 3px 0 #FFFFFF) drop-shadow(0 -3px 0 #FFFFFF) drop-shadow(2px 2px 0 #FFFFFF) drop-shadow(-2px 2px 0 #FFFFFF) drop-shadow(2px -2px 0 #FFFFFF) drop-shadow(-2px -2px 0 #FFFFFF) drop-shadow(0 6px 14px rgba(61, 37, 48, 0.16))'
                  : undefined,
              }}
            />

            {isSelected && (
              <div className="absolute top-2 left-2 flex items-center flex-wrap gap-1 z-30">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    updateItem(item.id, { flippedX: !item.flippedX });
                  }}
                  className="px-2 py-1 rounded-lg text-[10px] font-semibold flex items-center gap-1 bg-black/55 text-white backdrop-blur-sm hover:bg-black/75"
                  title="Flip Horizontal"
                >
                  <FlipHorizontal2 size={11} />
                  <span>Flip</span>
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (item.cutoutMeta) {
                      window.dispatchEvent(new CustomEvent('sparkie-edit-cutout', { detail: item.id }));
                    } else {
                      setTool('cutout');
                      showToast('Cutout Tool ON — zoom in & trace right over the image! ✦');
                    }
                  }}
                  className="px-2 py-1 rounded-lg text-[10px] font-semibold flex items-center gap-1 bg-black/55 text-white backdrop-blur-sm hover:bg-black/75"
                  title={
                    item.cutoutMeta
                      ? 'Adjust cutout handles on this sticker'
                      : 'On-Canvas Image Cutout & Magic BG Remover'
                  }
                >
                  <Scissors size={11} />
                  <span>{item.cutoutMeta ? 'Edit Cut' : 'Cutout'}</span>
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    updateItem(item.id, { stickerOutline: !item.stickerOutline });
                  }}
                  className="px-2 py-1 rounded-lg text-[10px] font-semibold flex items-center gap-1 backdrop-blur-sm transition-colors"
                  style={{
                    background: item.stickerOutline ? 'var(--accent)' : 'rgba(0,0,0,0.55)',
                    color: '#FFFFFF',
                  }}
                  title="Toggle white die-cut sticker outline"
                >
                  <Sparkles size={11} />
                  <span>Outline</span>
                </button>

                <button
                  type="button"
                  onClick={handleExtractPalette}
                  disabled={extracting}
                  className="px-2 py-1 rounded-lg text-[10px] font-semibold flex items-center gap-1 bg-black/55 text-white backdrop-blur-sm hover:bg-black/75 disabled:opacity-50"
                  title="Extract top 5 dominant colors into a Sparkie Palette Card"
                >
                  <Palette size={11} />
                  <span>Palette</span>
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    updateItem(item.id, { showDetails: !showDetails });
                  }}
                  className="px-2 py-1 rounded-lg text-[10px] font-semibold flex items-center gap-1 backdrop-blur-sm transition-colors"
                  style={{
                    background: showDetails ? 'var(--accent)' : 'rgba(0,0,0,0.55)',
                    color: '#FFFFFF',
                  }}
                  title="Toggle file name & pixel dimensions"
                >
                  <Info size={11} />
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
    </>
  );
};
