import type { CanvasItem, Viewport } from '../types/canvas';

/**
 * Generates a lightweight 320x200 preview thumbnail data URL of the canvas artwork and reference items.
 */
export function generateBoardThumbnail(
  sourceCanvas: HTMLCanvasElement | null,
  items: CanvasItem[],
  viewport: Viewport,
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

    // 1. Fill canvas background
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, thumbWidth, thumbHeight);

    // 2. Draw composite sketch strokes if available
    if (sourceCanvas && sourceCanvas.width > 0 && sourceCanvas.height > 0) {
      ctx.drawImage(sourceCanvas, 0, 0, thumbWidth, thumbHeight);
    }

    // 3. Draw miniature silhouettes of canvas items (images, notes, palettes)
    const scale = Math.min(
      thumbWidth / Math.max(1, window.innerWidth || 1200),
      thumbHeight / Math.max(1, window.innerHeight || 800)
    );

    ctx.save();
    for (const item of items) {
      if (item.visible === false) continue;
      // Convert world coordinate to miniature screen coordinate
      const sx = (item.x * viewport.zoom + viewport.x) * scale;
      const sy = (item.y * viewport.zoom + viewport.y) * scale;
      const sw = Math.max(4, item.width * viewport.zoom * scale);
      const sh = Math.max(4, item.height * viewport.zoom * scale);

      if (sx + sw < 0 || sx > thumbWidth || sy + sh < 0 || sy > thumbHeight) {
        continue;
      }

      if (item.type === 'image') {
        ctx.fillStyle = 'rgba(229, 115, 153, 0.25)';
        ctx.strokeStyle = 'rgba(229, 115, 153, 0.6)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(sx, sy, sw, sh, 2);
        ctx.fill();
        ctx.stroke();
      } else if (item.type === 'note') {
        ctx.fillStyle = item.bgColor || 'rgba(255, 232, 240, 0.9)';
        ctx.strokeStyle = 'rgba(200, 160, 180, 0.5)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(sx, sy, sw, sh, 2);
        ctx.fill();
        ctx.stroke();
      } else if (item.type === 'palette' || item.type === 'swatch') {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.strokeStyle = 'rgba(229, 115, 153, 0.4)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(sx, sy, sw, sh, 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.restore();

    return thumbCanvas.toDataURL('image/jpeg', 0.65);
  } catch {
    return null;
  }
}
