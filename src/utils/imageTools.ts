import { fetchImageDataUrlNative, isTauriRuntime } from './desktop';

/**
 * Image Artist Utilities:
 * 1) extractDominantColors: pulls 5 distinct dominant hex colors from any reference image
 * 2) cutoutImagePolygon: smooth quadratic-Bezier cutout with soft feathering & optional die-cut sticker border
 * 3) magicRemoveBgFromImage: 1-click flood-fill background remover with soft edge feathering & sticker border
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
  if (src.startsWith('data:') || src.startsWith('blob:')) {
    return loadImgRaw(src, false);
  }
  if (isTauriRuntime() && (src.startsWith('http://') || src.startsWith('https://'))) {
    const dataUrl = await fetchImageDataUrlNative(src);
    if (dataUrl) {
      const loaded = await loadImgRaw(dataUrl, false);
      if (loaded) return loaded;
    }
  }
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

  const buckets = new Map<number, { r: number; g: number; b: number; w: number }>();
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a < 120) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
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

  picked.sort((a, b) => (b.r * 0.299 + b.g * 0.587 + b.b * 0.114) - (a.r * 0.299 + a.g * 0.587 + a.b * 0.114));
  return picked.map((c) => rgbToHex(c.r, c.g, c.b));
}

/** Multi-pass Chaikin corner-cutting smoothing for silky, non-bumpy die-cut curves */
function smoothClosedPolygon(pts: [number, number][], passes = 2): [number, number][] {
  let curr = pts;
  for (let p = 0; p < passes; p++) {
    if (curr.length < 4 || curr.length > 600) break;
    const next: [number, number][] = [];
    const n = curr.length;
    for (let i = 0; i < n; i++) {
      const a = curr[i];
      const b = curr[(i + 1) % n];
      next.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25]);
      next.push([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    curr = next;
  }
  return curr;
}

/** Traces a smooth closed quadratic Bezier curve through polygon midpoints (zero jagged corners!) */
function traceSmoothClosedPath(ctx: CanvasRenderingContext2D, pts: [number, number][]) {
  const smooth = smoothClosedPolygon(pts, 2);
  const n = smooth.length;
  if (n < 3) return;
  const midX0 = (smooth[n - 1][0] + smooth[0][0]) / 2;
  const midY0 = (smooth[n - 1][1] + smooth[0][1]) / 2;
  ctx.beginPath();
  ctx.moveTo(midX0, midY0);
  for (let i = 0; i < n; i++) {
    const curr = smooth[i];
    const next = smooth[(i + 1) % n];
    const mx = (curr[0] + next[0]) / 2;
    const my = (curr[1] + next[1]) / 2;
    ctx.quadraticCurveTo(curr[0], curr[1], mx, my);
  }
  ctx.closePath();
}

/** Adds an optional crisp white die-cut scrapbook sticker outline around a transparent cutout canvas */
function applyStickerBorder(source: HTMLCanvasElement): HTMLCanvasElement {
  const pad = Math.max(8, Math.min(24, Math.round(Math.max(source.width, source.height) * 0.035)));
  const out = document.createElement('canvas');
  out.width = source.width + pad * 2;
  out.height = source.height + pad * 2;
  const ctx = out.getContext('2d');
  if (!ctx) return source;

  // Build pure-white silhouette of the cutout
  const sil = document.createElement('canvas');
  sil.width = source.width;
  sil.height = source.height;
  const sCtx = sil.getContext('2d');
  if (sCtx) {
    sCtx.drawImage(source, 0, 0);
    sCtx.globalCompositeOperation = 'source-in';
    sCtx.fillStyle = '#FFFFFF';
    sCtx.fillRect(0, 0, sil.width, sil.height);
  }

  // Stamp white silhouette in a smooth radial ring to form a clean die-cut sticker border
  const steps = 20;
  for (let i = 0; i < steps; i++) {
    const ang = (i / steps) * Math.PI * 2;
    ctx.drawImage(sil, pad + Math.cos(ang) * pad * 0.72, pad + Math.sin(ang) * pad * 0.72);
  }
  ctx.drawImage(source, pad, pad);
  return out;
}

export interface CutoutOptions {
  flippedX?: boolean;
  featherPx?: number;
  stickerBorder?: boolean;
  smoothCurve?: boolean;
}

export async function cutoutImagePolygon(
  src: string,
  normPoints: [number, number][],
  options: CutoutOptions = {}
): Promise<{ dataUrl: string; width: number; height: number } | null> {
  if (normPoints.length < 3) return null;
  const img = await loadImg(src);
  if (!img || img.naturalWidth === 0 || img.naturalHeight === 0) return null;

  const { flippedX = false, featherPx = 2, stickerBorder = false, smoothCurve = true } = options;
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;

  const pxPts: [number, number][] = normPoints.map(([nx, ny]) => [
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

  const feather = Math.max(0, Math.min(12, featherPx));
  const pad = Math.ceil(feather * 2) + 2;
  const cropMinX = Math.max(0, Math.floor(minX) - pad);
  const cropMinY = Math.max(0, Math.floor(minY) - pad);
  const cropMaxX = Math.min(iw, Math.ceil(maxX) + pad);
  const cropMaxY = Math.min(ih, Math.ceil(maxY) + pad);
  const cropW = Math.max(4, cropMaxX - cropMinX);
  const cropH = Math.max(4, cropMaxY - cropMinY);

  // 1) Render smooth feathered alpha mask
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = cropW;
  maskCanvas.height = cropH;
  const mCtx = maskCanvas.getContext('2d');
  if (!mCtx) return null;

  const localPts: [number, number][] = pxPts.map(([x, y]) => [x - cropMinX, y - cropMinY]);
  mCtx.save();
  if (feather > 0) {
    mCtx.filter = `blur(${feather}px)`;
  }
  mCtx.fillStyle = '#000000';
  if (smoothCurve && localPts.length >= 4) {
    traceSmoothClosedPath(mCtx, localPts);
  } else {
    mCtx.beginPath();
    mCtx.moveTo(localPts[0][0], localPts[0][1]);
    for (let i = 1; i < localPts.length; i++) mCtx.lineTo(localPts[i][0], localPts[i][1]);
    mCtx.closePath();
  }
  mCtx.fill();
  mCtx.restore();

  // 2) Composite image cleanly inside the smooth feathered mask
  const outCanvas = document.createElement('canvas');
  outCanvas.width = cropW;
  outCanvas.height = cropH;
  const ctx = outCanvas.getContext('2d');
  if (!ctx) return null;

  ctx.drawImage(maskCanvas, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.save();
  if (flippedX) {
    ctx.translate(iw - cropMinX, -cropMinY);
    ctx.scale(-1, 1);
    ctx.drawImage(img, 0, 0, iw, ih);
  } else {
    ctx.drawImage(img, -cropMinX, -cropMinY, iw, ih);
  }
  ctx.restore();

  const finalCanvas = stickerBorder ? applyStickerBorder(outCanvas) : outCanvas;
  return {
    dataUrl: finalCanvas.toDataURL('image/png'),
    width: finalCanvas.width,
    height: finalCanvas.height,
  };
}

export async function magicRemoveBgFromImage(
  src: string,
  normX: number,
  normY: number,
  options: { flippedX?: boolean; tolerance?: number; featherPx?: number; stickerBorder?: boolean } = {}
): Promise<{ dataUrl: string; width: number; height: number } | null> {
  const img = await loadImg(src);
  if (!img || img.naturalWidth === 0 || img.naturalHeight === 0) return null;

  const { flippedX = false, tolerance = 28, featherPx = 1.5, stickerBorder = false } = options;
  // Cap working resolution to 1200px max side for snappy < 80ms flood-fill performance
  const scale = Math.min(1, 1200 / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(4, Math.round(img.naturalWidth * scale));
  const h = Math.max(4, Math.round(img.naturalHeight * scale));

  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const wCtx = work.getContext('2d', { willReadFrequently: true });
  if (!wCtx) return null;

  wCtx.save();
  if (flippedX) {
    wCtx.translate(w, 0);
    wCtx.scale(-1, 1);
  }
  wCtx.drawImage(img, 0, 0, w, h);
  wCtx.restore();

  const imgData = wCtx.getImageData(0, 0, w, h);
  const data = imgData.data;

  const sx = Math.max(0, Math.min(w - 1, Math.round(normX * w)));
  const sy = Math.max(0, Math.min(h - 1, Math.round(normY * h)));
  const sIdx = (sy * w + sx) * 4;
  const tR = data[sIdx];
  const tG = data[sIdx + 1];
  const tB = data[sIdx + 2];
  const tA = data[sIdx + 3];

  const tol = Math.max(8, Math.round((tolerance / 100) * 185));
  const visited = new Uint8Array(w * h);
  const isBg = new Uint8Array(w * h);

  const matchesBg = (idx4: number) =>
    Math.abs(data[idx4] - tR) <= tol &&
    Math.abs(data[idx4 + 1] - tG) <= tol &&
    Math.abs(data[idx4 + 2] - tB) <= tol &&
    Math.abs(data[idx4 + 3] - tA) <= tol;

  const stack: number[] = [sx, sy];
  while (stack.length > 0) {
    const y = stack.pop()!;
    let x = stack.pop()!;
    const rowOff = y * w;
    while (x >= 0 && !visited[rowOff + x] && matchesBg((rowOff + x) * 4)) x--;
    x++;
    let spanAbove = false;
    let spanBelow = false;
    while (x < w && !visited[rowOff + x] && matchesBg((rowOff + x) * 4)) {
      const pos = rowOff + x;
      visited[pos] = 1;
      isBg[pos] = 1;
      if (y > 0) {
        const up = pos - w;
        const m = !visited[up] && matchesBg(up * 4);
        if (!spanAbove && m) {
          stack.push(x, y - 1);
          spanAbove = true;
        } else if (spanAbove && !m) spanAbove = false;
      }
      if (y < h - 1) {
        const dn = pos + w;
        const m = !visited[dn] && matchesBg(dn * 4);
        if (!spanBelow && m) {
          stack.push(x, y + 1);
          spanBelow = true;
        } else if (spanBelow && !m) spanBelow = false;
      }
      x++;
    }
  }

  // Build foreground alpha mask and compute tight foreground bounding box
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = w;
  maskCanvas.height = h;
  const mCtx = maskCanvas.getContext('2d');
  if (!mCtx) return null;
  const maskData = mCtx.createImageData(w, h);
  const md = maskData.data;

  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;
  for (let y = 0; y < h; y++) {
    const rowOff = y * w;
    for (let x = 0; x < w; x++) {
      if (isBg[rowOff + x] === 0 && data[(rowOff + x) * 4 + 3] > 8) {
        const i4 = (rowOff + x) * 4;
        md[i4 + 3] = 255;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX <= minX || maxY <= minY) return null;
  mCtx.putImageData(maskData, 0, 0);

  const pad = Math.ceil(featherPx * 2) + 2;
  const cMinX = Math.max(0, minX - pad);
  const cMinY = Math.max(0, minY - pad);
  const cMaxX = Math.min(w, maxX + pad + 1);
  const cMaxY = Math.min(h, maxY + pad + 1);
  const cw = Math.max(4, cMaxX - cMinX);
  const ch = Math.max(4, cMaxY - cMinY);

  const out = document.createElement('canvas');
  out.width = cw;
  out.height = ch;
  const oCtx = out.getContext('2d');
  if (!oCtx) return null;

  oCtx.save();
  if (featherPx > 0) oCtx.filter = `blur(${featherPx}px)`;
  oCtx.drawImage(maskCanvas, cMinX, cMinY, cw, ch, 0, 0, cw, ch);
  oCtx.restore();

  oCtx.globalCompositeOperation = 'source-in';
  oCtx.drawImage(work, cMinX, cMinY, cw, ch, 0, 0, cw, ch);

  const finalCanvas = stickerBorder ? applyStickerBorder(out) : out;
  return {
    dataUrl: finalCanvas.toDataURL('image/png'),
    width: finalCanvas.width,
    height: finalCanvas.height,
  };
}
