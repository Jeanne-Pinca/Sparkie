import type { CanvasItem, Viewport } from '../types/canvas';

interface CanvasRectData {
  width: number;
  height: number;
  dpr: number;
  offsetX: number;
  offsetY: number;
  overscanW: number;
  overscanH: number;
}

/**
 * Generates an exact 320x200 preview thumbnail data URL of the visible artwork and reference items.
 * Clips the overscan buffer cleanly to the visible viewport so artwork is never distorted or squashed.
 */
export function generateBoardThumbnail(
  sourceCanvas: HTMLCanvasElement | null,
  rectData: CanvasRectData | null,
  items: CanvasItem[] = [],
  viewport?: Viewport,
  bgColor = '#FFF5F8'
): string | null {
  try {
    const thumbWidth = 320;
    const thumbHeight = 200;
    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.width = thumbWidth;
    thumbCanvas.height = thumbHeight;
    const ctx = thumbCanvas.getContext('2d');
    if (!ctx) return null;

    // 1. Clean background fill
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, thumbWidth, thumbHeight);

    // 2. Draw sketch strokes from the visible viewport slice of the overscan canvas
    if (sourceCanvas && sourceCanvas.width > 0 && sourceCanvas.height > 0) {
      if (rectData && rectData.width > 0 && rectData.height > 0) {
        // Crop the exact visible screen viewport out of the 1.8x overscan canvas
        const dpr = rectData.dpr || 1;
        const sx = Math.max(0, Math.round(rectData.offsetX * dpr));
        const sy = Math.max(0, Math.round(rectData.offsetY * dpr));
        const sw = Math.min(sourceCanvas.width - sx, Math.round(rectData.width * dpr));
        const sh = Math.min(sourceCanvas.height - sy, Math.round(rectData.height * dpr));

        if (sw > 0 && sh > 0) {
          ctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, thumbWidth, thumbHeight);
        }
      } else {
        ctx.drawImage(sourceCanvas, 0, 0, thumbWidth, thumbHeight);
      }
    }

    // 3. Draw miniature representations of reference items on the board
    if (Array.isArray(items) && items.length > 0 && viewport) {
      const screenW = Math.max(1, rectData?.width || window.innerWidth || 1200);
      const screenH = Math.max(1, rectData?.height || window.innerHeight || 800);
      const scaleX = thumbWidth / screenW;
      const scaleY = thumbHeight / screenH;

      ctx.save();
      for (const item of items) {
        if (!item || item.visible === false) continue;
        const ix = typeof item.x === 'number' ? item.x : 0;
        const iy = typeof item.y === 'number' ? item.y : 0;
        const iw = typeof item.width === 'number' && item.width > 0 ? item.width : 100;
        const ih = typeof item.height === 'number' && item.height > 0 ? item.height : 80;

        // Convert world to mini thumbnail screen coords
        const sx = (ix * viewport.zoom + viewport.x) * scaleX;
        const sy = (iy * viewport.zoom + viewport.y) * scaleY;
        const sw = Math.max(4, iw * viewport.zoom * scaleX);
        const sh = Math.max(4, ih * viewport.zoom * scaleY);

        if (!isFinite(sx) || !isFinite(sy) || !isFinite(sw) || !isFinite(sh)) continue;
        if (sx + sw < 0 || sx > thumbWidth || sy + sh < 0 || sy > thumbHeight) continue;

        if (item.type === 'image') {
          ctx.fillStyle = 'rgba(255, 230, 240, 0.85)';
          ctx.strokeStyle = 'rgba(229, 115, 153, 0.7)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.rect(sx, sy, sw, sh);
          ctx.fill();
          ctx.stroke();
        } else if (item.type === 'note') {
          ctx.fillStyle = (item as any).bgColor || '#FFE8F0';
          ctx.strokeStyle = 'rgba(200, 160, 180, 0.5)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.rect(sx, sy, sw, sh);
          ctx.fill();
          ctx.stroke();
        } else if (item.type === 'palette' || item.type === 'swatch') {
          ctx.fillStyle = '#FFFFFF';
          ctx.strokeStyle = 'rgba(229, 115, 153, 0.4)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.rect(sx, sy, sw, sh);
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    return thumbCanvas.toDataURL('image/jpeg', 0.7);
  } catch {
    return null;
  }
}
