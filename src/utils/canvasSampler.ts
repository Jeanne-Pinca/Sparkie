function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

function parseCssColor(cssColor: string): string | null {
  const m = cssColor.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)/i);
  if (!m) return null;
  const alpha = m[4] !== undefined ? parseFloat(m[4]) : 1;
  if (alpha < 0.05) return null;
  return rgbToHex(parseInt(m[1], 10), parseInt(m[2], 10), parseInt(m[3], 10));
}

const imageSampleCanvas =
  typeof document !== 'undefined' ? document.createElement('canvas') : null;

function sampleImgElement(img: HTMLImageElement, clientX: number, clientY: number): string | null {
  if (!imageSampleCanvas || !img.complete || img.naturalWidth === 0) return null;
  const rect = img.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  const rx = (clientX - rect.left) / rect.width;
  const ry = (clientY - rect.top) / rect.height;
  if (rx < 0 || rx > 1 || ry < 0 || ry > 1) return null;

  const ix = Math.min(img.naturalWidth - 1, Math.max(0, Math.floor(rx * img.naturalWidth)));
  const iy = Math.min(img.naturalHeight - 1, Math.max(0, Math.floor(ry * img.naturalHeight)));
  try {
    imageSampleCanvas.width = 1;
    imageSampleCanvas.height = 1;
    const ctx = imageSampleCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.clearRect(0, 0, 1, 1);
    ctx.drawImage(img, ix, iy, 1, 1, 0, 0, 1, 1);
    const data = ctx.getImageData(0, 0, 1, 1).data;
    if (data[3] < 10) return null;
    return rgbToHex(data[0], data[1], data[2]);
  } catch {
    return null;
  }
}

/**
 * Samples the visible Sparkie pixel under `(clientX, clientY)` across:
 * 1) Active sketch strokes on `staticCanvas`
 * 2) Reference `<img>` cards
 * 3) Swatches / notes / DOM element background colors
 */
export function sampleSparkiePixel(
  clientX: number,
  clientY: number,
  staticCanvas: HTMLCanvasElement | null
): string | null {
  // 1) Sample strokes canvas first
  if (staticCanvas) {
    const rect = staticCanvas.getBoundingClientRect();
    if (
      clientX >= rect.left &&
      clientX <= rect.right &&
      clientY >= rect.top &&
      clientY <= rect.bottom &&
      rect.width > 0 &&
      rect.height > 0
    ) {
      const scaleX = staticCanvas.width / rect.width;
      const scaleY = staticCanvas.height / rect.height;
      const px = Math.floor((clientX - rect.left) * scaleX);
      const py = Math.floor((clientY - rect.top) * scaleY);
      const ctx = staticCanvas.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        try {
          const data = ctx.getImageData(px, py, 1, 1).data;
          if (data[3] > 20) {
            return rgbToHex(data[0], data[1], data[2]);
          }
        } catch {
          // ignore
        }
      }
    }
  }

  // 2) Walk DOM elements at point for images or colored surfaces
  const elements = document.elementsFromPoint(clientX, clientY);
  for (const el of elements) {
    if (el instanceof HTMLImageElement) {
      const hex = sampleImgElement(el, clientX, clientY);
      if (hex) return hex;
    }
    const htmlEl = el as HTMLElement;
    if (htmlEl.dataset?.swatchHex) {
      return htmlEl.dataset.swatchHex.toUpperCase();
    }
    const bg = window.getComputedStyle(el).backgroundColor;
    const parsed = parseCssColor(bg);
    if (parsed) return parsed;
  }

  return null;
}
