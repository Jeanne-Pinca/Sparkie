import type { CanvasItem, ImageItem, NoteItem, PaletteItem, SwatchItem, Viewport } from '../types/canvas';

interface CanvasRectData {
  width: number;
  height: number;
  dpr: number;
  offsetX: number;
  offsetY: number;
  overscanW: number;
  overscanH: number;
}

function loadImgSafe(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    if (!src.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    const timer = setTimeout(() => resolve(null), 1500);
    img.onload = () => {
      clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

/**
 * Generates a crisp 400x250 preview thumbnail of the visible board:
 * 1) Draws actual reference images, colored palette swatches, and sticky notes cleanly
 * 2) Composites the exact visible viewport slice of sketch strokes on top (no distortion!)
 */
export async function generateBoardThumbnail(
  sourceCanvas: HTMLCanvasElement | null,
  rectData: CanvasRectData | null,
  items: CanvasItem[] = [],
  viewport?: Viewport,
  bgColor = '#FFF5F8'
): Promise<string | null> {
  try {
    const thumbWidth = 400;
    const thumbHeight = 250;
    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.width = thumbWidth;
    thumbCanvas.height = thumbHeight;
    const ctx = thumbCanvas.getContext('2d');
    if (!ctx) return null;

    // 1. Clean canvas background fill
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, thumbWidth, thumbHeight);

    const screenW = Math.max(1, rectData?.width || window.innerWidth || 1200);
    const screenH = Math.max(1, rectData?.height || window.innerHeight || 800);
    // Preserve aspect ratio (cover-fit the visible screen into 400x250 so nothing is squashed!)
    const scale = Math.min(thumbWidth / screenW, thumbHeight / screenH);
    const padX = (thumbWidth - screenW * scale) / 2;
    const padY = (thumbHeight - screenH * scale) / 2;

    // 2. Draw actual board items (images, notes, palettes, swatches) sorted by zIndex
    if (Array.isArray(items) && items.length > 0 && viewport) {
      const sortedItems = [...items]
        .filter((it) => it && it.visible !== false)
        .sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0));

      // Preload image elements in parallel
      const loadedImgs = new Map<string, HTMLImageElement>();
      await Promise.all(
        sortedItems
          .filter((it): it is ImageItem => it.type === 'image' && Boolean(it.src))
          .map(async (it) => {
            const img = await loadImgSafe(it.src);
            if (img) loadedImgs.set(it.id, img);
          })
      );

      for (const item of sortedItems) {
        const ix = typeof item.x === 'number' ? item.x : 0;
        const iy = typeof item.y === 'number' ? item.y : 0;
        const iw = typeof item.width === 'number' && item.width > 0 ? item.width : 100;
        const ih = typeof item.height === 'number' && item.height > 0 ? item.height : 80;

        const sx = padX + (ix * viewport.zoom + viewport.x) * scale;
        const sy = padY + (iy * viewport.zoom + viewport.y) * scale;
        const sw = iw * viewport.zoom * scale;
        const sh = ih * viewport.zoom * scale;

        if (!isFinite(sx) || !isFinite(sy) || !isFinite(sw) || !isFinite(sh)) continue;
        if (sw < 2 || sh < 2) continue;
        if (sx + sw < 0 || sx > thumbWidth || sy + sh < 0 || sy > thumbHeight) continue;

        ctx.save();
        ctx.globalAlpha = item.opacity ?? 1;

        if (item.type === 'image') {
          const img = loadedImgs.get(item.id);
          drawRoundedRectPath(ctx, sx, sy, sw, sh, Math.min(6, sw * 0.08));
          ctx.clip();
          if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
            if (item.flippedX) {
              ctx.translate(sx + sw, sy);
              ctx.scale(-1, 1);
              ctx.drawImage(img, 0, 0, sw, sh);
            } else {
              ctx.drawImage(img, sx, sy, sw, sh);
            }
          } else {
            ctx.fillStyle = 'rgba(229, 115, 153, 0.14)';
            ctx.fill();
          }
        } else if (item.type === 'note') {
          const note = item as NoteItem;
          drawRoundedRectPath(ctx, sx, sy, sw, sh, 4);
          ctx.fillStyle = note.bgColor || '#FFE8F0';
          ctx.fill();
          ctx.strokeStyle = 'rgba(214, 114, 150, 0.25)';
          ctx.lineWidth = 1;
          ctx.stroke();
        } else if (item.type === 'palette') {
          const pal = item as PaletteItem;
          drawRoundedRectPath(ctx, sx, sy, sw, sh, 4);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(214, 114, 150, 0.22)';
          ctx.lineWidth = 0.8;
          ctx.stroke();
          // Draw actual miniature color swatch dots inside the palette card
          const swatches = Array.isArray(pal.swatches) ? pal.swatches.slice(0, 6) : [];
          const dotR = Math.max(2, Math.min(5, sw * 0.14));
          swatches.forEach((swItem, idx) => {
            const dx = sx + 6 + (idx % 3) * (dotR * 2.4);
            const dy = sy + 8 + Math.floor(idx / 3) * (dotR * 2.4);
            if (dx + dotR < sx + sw && dy + dotR < sy + sh) {
              ctx.beginPath();
              ctx.arc(dx, dy, dotR, 0, Math.PI * 2);
              ctx.fillStyle = swItem.hex || '#E57399';
              ctx.fill();
            }
          });
        } else if (item.type === 'swatch') {
          const swCard = item as SwatchItem;
          drawRoundedRectPath(ctx, sx, sy, sw, sh, 4);
          ctx.fillStyle = swCard.hex || '#E57399';
          ctx.fill();
        } else if (item.type === 'frame') {
          drawRoundedRectPath(ctx, sx, sy, sw, sh, 3);
          if (item.bgColor && item.bgColor !== 'transparent') {
            ctx.fillStyle = item.bgColor;
            ctx.fill();
          }
          ctx.strokeStyle = 'rgba(229, 115, 153, 0.55)';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // 3. Draw sketch strokes cleanly from the exact visible viewport slice (aspect-preserved!)
    if (sourceCanvas && sourceCanvas.width > 0 && sourceCanvas.height > 0) {
      if (rectData && rectData.width > 0 && rectData.height > 0) {
        const dpr = rectData.dpr || 1;
        const sx = Math.max(0, Math.round(rectData.offsetX * dpr));
        const sy = Math.max(0, Math.round(rectData.offsetY * dpr));
        const sw = Math.min(sourceCanvas.width - sx, Math.round(rectData.width * dpr));
        const sh = Math.min(sourceCanvas.height - sy, Math.round(rectData.height * dpr));
        if (sw > 0 && sh > 0) {
          ctx.drawImage(
            sourceCanvas,
            sx,
            sy,
            sw,
            sh,
            padX,
            padY,
            screenW * scale,
            screenH * scale
          );
        }
      } else {
        ctx.drawImage(sourceCanvas, padX, padY, screenW * scale, screenH * scale);
      }
    }

    return thumbCanvas.toDataURL('image/jpeg', 0.78);
  } catch {
    return null;
  }
}
