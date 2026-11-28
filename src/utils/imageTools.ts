import { fetchImageDataUrlNative, isTauriRuntime } from './desktop';

/**
 * Image Artist Utilities:
 * 1) extractDominantColors: pulls 5 distinct dominant hex colors from any reference image
 * 2) cutoutImagePolygon: extracts a crisp transparent PNG sticker from a freehand polygon
 */

function loadImgRaw(src: string, useCors: boolean): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    if (useCors && !src.startsWith('data:')) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function loadImg(src: string): Promise<HTMLImageElement | null> {
  if (!src) return null;
  // Data & blob URLs load directly with zero CORS issues
  if (src.startsWith('data:') || src.startsWith('blob:')) {
    return loadImgRaw(src, false);
  }
  // For remote URLs (Pinterest, Google Images, etc.), use Tauri's native CORS-free fetcher first!
  if (isTauriRuntime() && (src.startsWith('http://') || src.startsWith('https://'))) {
    const dataUrl = await fetchImageDataUrlNative(src);
    if (dataUrl) {
      const loaded = await loadImgRaw(dataUrl, false);
      if (loaded) return loaded;
    }
  }
  // Browser fallback: try anonymous CORS
  return loadImgRaw(src, true);
}

function rgbToHex(r: number, g: number, b: number): string {
  const c = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`.toUpperCase();
}

export async function extractDominantColors(src: string, count = 5): Promise<string[]> {
  const img = await loadImg(src);
  if (!img || img.naturalWidth === 0 || img.naturalHeight === 0) return [];

  const size = 72;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return [];

  ctx.drawImage(img, 0, 0, size, size);
  const data = ctx.getImageData(0, 0, size, size).data;

  // Quantize into 5-bit RGB buckets (32x32x32) and accumulate weighted sums
  const buckets = new Map<number, { r: number; g: number; b: number; w: number }>();
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a < 120) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    // Slightly boost colorful pixels so pastel/accent hues aren't drowned out by backgrounds
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const satBoost = 1 + ((maxC - minC) / 255) * 1.4;
    const prev = buckets.get(key);
    if (prev) {
      prev.r += r * satBoost;
      prev.g += g * satBoost;
      prev.b += b * satBoost;
      prev.w += satBoost;
    } else {
      buckets.set(key, { r: r * satBoost, g: g * satBoost, b: b * satBoost, w: satBoost });
    }
  }

  const sorted = Array.from(buckets.values())
    .map((bk) => ({ r: bk.r / bk.w, g: bk.g / bk.w, b: bk.b / bk.w, w: bk.w }))
    .sort((a, b) => b.w - a.w);

  // Pick distinct colors (minimum Euclidean distance in RGB space so swatches look diverse)
  const picked: { r: number; g: number; b: number }[] = [];
  for (const minDist of [58, 38, 22, 0]) {
    for (const c of sorted) {
      if (picked.length >= count) break;
      const tooClose = picked.some(
        (p) => Math.hypot(p.r - c.r, p.g - c.g, p.b - c.b) < minDist
      );
      if (!tooClose) picked.push(c);
    }
    if (picked.length >= count) break;
  }

  // Sort light -> dark for a clean studio palette look
  picked.sort((a, b) => (b.r * 0.299 + b.g * 0.587 + b.b * 0.114) - (a.r * 0.299 + a.g * 0.587 + a.b * 0.114));
  return picked.map((c) => rgbToHex(c.r, c.g, c.b));
}

export async function cutoutImagePolygon(
  src: string,
  normPoints: [number, number][],
  flippedX = false
): Promise<{ dataUrl: string; width: number; height: number } | null> {
  if (normPoints.length < 3) return null;
  const img = await loadImg(src);
  if (!img || img.naturalWidth === 0 || img.naturalHeight === 0) return null;

  const iw = img.naturalWidth;
  const ih = img.naturalHeight;

  const pxPts = normPoints.map(([nx, ny]) => [
    Math.max(0, Math.min(iw, nx * iw)),
    Math.max(0, Math.min(ih, ny * ih)),
  ]);

  let minX = iw;
  let minY = ih;
  let maxX = 0;
  let maxY = 0;
  for (const [x, y] of pxPts) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }

  const cropW = Math.max(4, Math.ceil(maxX - minX));
  const cropH = Math.max(4, Math.ceil(maxY - minY));

  const canvas = document.createElement('canvas');
  canvas.width = cropW;
  canvas.height = cropH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(pxPts[0][0] - minX, pxPts[0][1] - minY);
  for (let i = 1; i < pxPts.length; i++) {
    ctx.lineTo(pxPts[i][0] - minX, pxPts[i][1] - minY);
  }
  ctx.closePath();
  ctx.clip();

  if (flippedX) {
    ctx.translate(iw - minX, -minY);
    ctx.scale(-1, 1);
    ctx.drawImage(img, 0, 0, iw, ih);
  } else {
    ctx.drawImage(img, -minX, -minY, iw, ih);
  }
  ctx.restore();

  return {
    dataUrl: canvas.toDataURL('image/png'),
    width: cropW,
    height: cropH,
  };
}
