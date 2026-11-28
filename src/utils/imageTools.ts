import { fetchImageDataUrlNative, isTauriRuntime } from './desktop';
import type { CutoutNode, SelectionRegion } from '../types/canvas';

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

/**
 * Area-preserving closed-ring smoothing (uniform arc-length resample + Taubin λ/μ passes)
 * smoothness = 0 returns exact original ring; 40 = silky anti-wobble; 100 = soft rounded sticker
 */
export function smoothClosedRing(ring: [number, number][], smoothness: number): [number, number][] {
  const clean =
    ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]
      ? ring.slice(0, -1)
      : ring;
  if (clean.length < 3 || smoothness <= 0) return clean;

  const s = Math.max(0, Math.min(1, smoothness / 100));
  // Compute perimeter and bounding diagonal so smoothing is scale-invariant across world & pixel coords
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  let perim = 0;
  for (let i = 0; i < clean.length; i++) {
    const a = clean[i];
    const b = clean[(i + 1) % clean.length];
    if (a[0] < minX) minX = a[0];
    if (a[0] > maxX) maxX = a[0];
    if (a[1] < minY) minY = a[1];
    if (a[1] > maxY) maxY = a[1];
    perim += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const diag = Math.max(1, Math.hypot(maxX - minX, maxY - minY));
  if (perim < 1e-3) return clean;

  // 1) Uniform arc-length resampling (removes dense hand-jitter clusters so smoothing is even everywhere)
  const targetStep = diag * (0.008 + s * 0.03);
  const sampleCount = Math.max(10, Math.min(180, Math.round(perim / Math.max(1e-3, targetStep))));
  const stepLen = perim / sampleCount;
  const resampled: [number, number][] = [];
  let segIdx = 0;
  let segAccum = 0;
  let curSegLen = Math.hypot(clean[1][0] - clean[0][0], clean[1][1] - clean[0][1]);

  for (let k = 0; k < sampleCount; k++) {
    const targetDist = k * stepLen;
    while (segAccum + curSegLen < targetDist && segIdx < clean.length - 1) {
      segAccum += curSegLen;
      segIdx++;
      const a = clean[segIdx];
      const b = clean[(segIdx + 1) % clean.length];
      curSegLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
    }
    const a = clean[segIdx];
    const b = clean[(segIdx + 1) % clean.length];
    const t = curSegLen > 1e-6 ? Math.max(0, Math.min(1, (targetDist - segAccum) / curSegLen)) : 0;
    resampled.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }

  // 2) Area-preserving Taubin smoothing (eliminates wobble without shrinking the silhouette!)
  const passes = Math.max(1, Math.round(1 + s * 9));
  let pts = resampled;
  const n = pts.length;
  for (let p = 0; p < passes; p++) {
    const nextA: [number, number][] = new Array(n);
    for (let i = 0; i < n; i++) {
      const prev = pts[(i - 1 + n) % n];
      const curr = pts[i];
      const next = pts[(i + 1) % n];
      const avgX = (prev[0] + next[0]) * 0.5;
      const avgY = (prev[1] + next[1]) * 0.5;
      nextA[i] = [curr[0] + 0.5 * (avgX - curr[0]), curr[1] + 0.5 * (avgY - curr[1])];
    }
    const nextB: [number, number][] = new Array(n);
    for (let i = 0; i < n; i++) {
      const prev = nextA[(i - 1 + n) % n];
      const curr = nextA[i];
      const next = nextA[(i + 1) % n];
      const avgX = (prev[0] + next[0]) * 0.5;
      const avgY = (prev[1] + next[1]) * 0.5;
      nextB[i] = [curr[0] - 0.44 * (avgX - curr[0]), curr[1] - 0.44 * (avgY - curr[1])];
    }
    pts = nextB;
  }
  return pts;
}

/** Converts a boolean SelectionRegion into a live smoothed SVG path (matches cutoutImageRegion 1:1!) */
export function smoothRegionToSvgPath(region: SelectionRegion, smoothness: number): string {
  const parts: string[] = [];
  for (const poly of region) {
    for (const ring of poly) {
      const pts = smoothClosedRing(ring, smoothness);
      const n = pts.length;
      if (n < 3) continue;
      if (smoothness <= 0) {
        parts.push(`M ${pts[0][0]} ${pts[0][1]}`);
        for (let i = 1; i < n; i++) parts.push(`L ${pts[i][0]} ${pts[i][1]}`);
        parts.push('Z');
      } else {
        const midX0 = (pts[n - 1][0] + pts[0][0]) / 2;
        const midY0 = (pts[n - 1][1] + pts[0][1]) / 2;
        parts.push(`M ${midX0} ${midY0}`);
        for (let i = 0; i < n; i++) {
          const curr = pts[i];
          const next = pts[(i + 1) % n];
          const mx = (curr[0] + next[0]) / 2;
          const my = (curr[1] + next[1]) / 2;
          parts.push(`Q ${curr[0]} ${curr[1]} ${mx} ${my}`);
        }
        parts.push('Z');
      }
    }
  }
  return parts.join(' ');
}

/** Traces a smoothed closed quadratic Bezier curve onto an existing Canvas 2D path (supports evenodd holes!) */
function addSmoothClosedRingToPath(
  ctx: CanvasRenderingContext2D,
  pts: [number, number][],
  smoothness: number
) {
  const smooth = smoothClosedRing(pts, smoothness);
  const n = smooth.length;
  if (n < 3) return;
  if (smoothness <= 0) {
    ctx.moveTo(smooth[0][0], smooth[0][1]);
    for (let i = 1; i < n; i++) ctx.lineTo(smooth[i][0], smooth[i][1]);
    ctx.closePath();
    return;
  }
  const midX0 = (smooth[n - 1][0] + smooth[0][0]) / 2;
  const midY0 = (smooth[n - 1][1] + smooth[0][1]) / 2;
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

/** Extracts a smooth feathered PNG cutout from a boolean SelectionRegion (supports +Add, -Sub, multiple pieces & inner holes!) */
export async function cutoutImageRegion(
  src: string,
  normRegion: SelectionRegion,
  options: CutoutOptions = {}
): Promise<{ dataUrl: string; width: number; height: number } | null> {
  if (!normRegion.length) return null;
  const img = await loadImg(src);
  if (!img || img.naturalWidth === 0 || img.naturalHeight === 0) return null;

  const { flippedX = false, featherPx = 2, stickerBorder = false, smoothCurve = true, smoothness } = options;
  const effSmooth = smoothness !== undefined ? smoothness : smoothCurve ? 40 : 0;
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;

  let minX = iw;
  let minY = ih;
  let maxX = 0;
  let maxY = 0;
  let hasPoint = false;

  const pxRegion: SelectionRegion = normRegion.map((poly) =>
    poly.map((ring) =>
      ring.map(([nx, ny]) => {
        const x = Math.max(0, Math.min(iw, nx * iw));
        const y = Math.max(0, Math.min(ih, ny * ih));
        hasPoint = true;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        return [x, y] as [number, number];
      })
    )
  );
  if (!hasPoint) return null;

  const feather = Math.max(0, Math.min(12, featherPx));
  const pad = Math.ceil(feather * 2) + 4;
  const cropMinX = Math.max(0, Math.floor(minX) - pad);
  const cropMinY = Math.max(0, Math.floor(minY) - pad);
  const cropMaxX = Math.min(iw, Math.ceil(maxX) + pad);
  const cropMaxY = Math.min(ih, Math.ceil(maxY) + pad);
  const cropW = Math.max(4, cropMaxX - cropMinX);
  const cropH = Math.max(4, cropMaxY - cropMinY);

  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = cropW;
  maskCanvas.height = cropH;
  const mCtx = maskCanvas.getContext('2d');
  if (!mCtx) return null;

  mCtx.save();
  if (feather > 0) mCtx.filter = `blur(${feather}px)`;
  mCtx.fillStyle = '#000000';
  mCtx.beginPath();
  for (const poly of pxRegion) {
    for (const ring of poly) {
      const localRing: [number, number][] = ring.map(([x, y]) => [x - cropMinX, y - cropMinY]);
      if (localRing.length < 3) continue;
      addSmoothClosedRingToPath(mCtx, localRing, effSmooth);
    }
  }
  mCtx.fill('evenodd');
  mCtx.restore();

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
  smoothness?: number;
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

/** Perpendicular distance from point p to segment ab */
function pointToSegmentDist(p: [number, number], a: [number, number], b: [number, number]): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / lenSq));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

function rdpOpen(pts: [number, number][], eps: number): [number, number][] {
  if (pts.length <= 2) return pts;
  let maxDist = 0;
  let idx = 0;
  const first = pts[0];
  const last = pts[pts.length - 1];
  for (let i = 1; i < pts.length - 1; i++) {
    const d = pointToSegmentDist(pts[i], first, last);
    if (d > maxDist) {
      maxDist = d;
      idx = i;
    }
  }
  if (maxDist > eps) {
    const left = rdpOpen(pts.slice(0, idx + 1), eps);
    const right = rdpOpen(pts.slice(idx), eps);
    return [...left.slice(0, -1), ...right];
  }
  return [first, last];
}

/** Smartly simplifies a closed freehand trace into clean Figma-like anchor points (~8–16 nodes) */
export function simplifyClosedPathRdp(pts: [number, number][], maxNodes = 15): [number, number][] {
  if (pts.length <= 4) return pts;
  // Find bounding span to calibrate epsilon
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const [x, y] of pts) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const diag = Math.max(10, Math.hypot(maxX - minX, maxY - minY));
  // Split closed ring at the two farthest points for balanced RDP simplification
  let farIdx = Math.floor(pts.length / 2);
  let farDist = -1;
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]);
    if (d > farDist) {
      farDist = d;
      farIdx = i;
    }
  }
  const halfA = pts.slice(0, farIdx + 1);
  const halfB = [...pts.slice(farIdx), pts[0]];

  let eps = diag * 0.012;
  let best: [number, number][] = pts;
  for (let iter = 0; iter < 16; iter++) {
    const sA = rdpOpen(halfA, eps);
    const sB = rdpOpen(halfB, eps);
    const merged = [...sA.slice(0, -1), ...sB.slice(0, -1)];
    if (merged.length >= 4) best = merged;
    if (merged.length <= maxNodes) break;
    eps *= 1.32;
  }
  return best;
}

/** Computes smooth, non-overshooting Catmull-Rom cubic Bezier handles for anchor index i */
export function computeSmoothHandlesForNode(
  pts: { x: number; y: number }[],
  i: number
): { hIn: [number, number]; hOut: [number, number] } {
  const n = pts.length;
  const prev = pts[(i - 1 + n) % n];
  const curr = pts[i];
  const next = pts[(i + 1) % n];
  const dx = next.x - prev.x;
  const dy = next.y - prev.y;
  const chord = Math.hypot(dx, dy);
  if (chord < 1e-4) return { hIn: [0, 0], hOut: [0, 0] };
  const ux = dx / chord;
  const uy = dy / chord;
  const distPrev = Math.hypot(curr.x - prev.x, curr.y - prev.y);
  const distNext = Math.hypot(next.x - curr.x, next.y - curr.y);
  const lenIn = Math.min(distPrev * 0.34, chord * 0.22);
  const lenOut = Math.min(distNext * 0.34, chord * 0.22);
  return {
    hIn: [-ux * lenIn, -uy * lenIn],
    hOut: [ux * lenOut, uy * lenOut],
  };
}

/** Converts raw points into Figma-style CutoutNodes (smooth cubic Bezier or crisp corners) */
export function buildCutoutNodesFromPoints(pts: [number, number][], smooth = true): CutoutNode[] {
  const base = pts.map(([x, y]) => ({ x, y }));
  if (!smooth || base.length < 3) {
    return base.map((p) => ({ x: p.x, y: p.y, hIn: [0, 0], hOut: [0, 0], mode: 'corner' }));
  }
  return base.map((p, i) => {
    const { hIn, hOut } = computeSmoothHandlesForNode(base, i);
    return { x: p.x, y: p.y, hIn, hOut, mode: 'smooth' };
  });
}

/** Builds an exact closed SVG cubic Bezier path string from CutoutNodes */
export function cutoutNodesToSvgPath(nodes: CutoutNode[]): string {
  const n = nodes.length;
  if (n < 2) return '';
  const parts: string[] = [`M ${nodes[0].x} ${nodes[0].y}`];
  for (let i = 0; i < n; i++) {
    const a = nodes[i];
    const b = nodes[(i + 1) % n];
    const cp1x = a.x + (a.hOut?.[0] ?? 0);
    const cp1y = a.y + (a.hOut?.[1] ?? 0);
    const cp2x = b.x + (b.hIn?.[0] ?? 0);
    const cp2y = b.y + (b.hIn?.[1] ?? 0);
    parts.push(`C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${b.x} ${b.y}`);
  }
  parts.push('Z');
  return parts.join(' ');
}

/** Evaluates a cubic Bezier segment at parameter t in [0, 1] */
export function evalCubicBezier(a: CutoutNode, b: CutoutNode, t: number): [number, number] {
  const mt = 1 - t;
  const p0x = a.x, p0y = a.y;
  const p1x = a.x + (a.hOut?.[0] ?? 0), p1y = a.y + (a.hOut?.[1] ?? 0);
  const p2x = b.x + (b.hIn?.[0] ?? 0), p2y = b.y + (b.hIn?.[1] ?? 0);
  const p3x = b.x, p3y = b.y;
  const x = mt * mt * mt * p0x + 3 * mt * mt * t * p1x + 3 * mt * t * t * p2x + t * t * t * p3x;
  const y = mt * mt * mt * p0y + 3 * mt * mt * t * p1y + 3 * mt * t * t * p2y + t * t * t * p3y;
  return [x, y];
}

/** Inserts a new smooth node on segment (segIdx -> segIdx+1) using exact De Casteljau subdivision at t=0.5 */
export function subdivideCutoutSegment(
  nodes: CutoutNode[],
  segIdx: number
): { nodes: CutoutNode[]; insertedIndex: number } {
  const n = nodes.length;
  const nextIdx = (segIdx + 1) % n;
  const a = nodes[segIdx];
  const b = nodes[nextIdx];
  const p0: [number, number] = [a.x, a.y];
  const p1: [number, number] = [a.x + (a.hOut?.[0] ?? 0), a.y + (a.hOut?.[1] ?? 0)];
  const p2: [number, number] = [b.x + (b.hIn?.[0] ?? 0), b.y + (b.hIn?.[1] ?? 0)];
  const p3: [number, number] = [b.x, b.y];
  const mid = (u: [number, number], v: [number, number]): [number, number] => [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2];

  const q0 = mid(p0, p1);
  const q1 = mid(p1, p2);
  const q2 = mid(p2, p3);
  const r0 = mid(q0, q1);
  const r1 = mid(q1, q2);
  const s = mid(r0, r1);

  const updatedA: CutoutNode = { ...a, hOut: [q0[0] - a.x, q0[1] - a.y] };
  const updatedB: CutoutNode = { ...b, hIn: [q2[0] - b.x, q2[1] - b.y] };
  const inserted: CutoutNode = {
    x: s[0],
    y: s[1],
    hIn: [r0[0] - s[0], r0[1] - s[1]],
    hOut: [r1[0] - s[0], r1[1] - s[1]],
    mode: 'smooth',
  };

  const out = [...nodes];
  out[segIdx] = updatedA;
  out[nextIdx] = updatedB;
  const insertAt = segIdx + 1;
  out.splice(insertAt, 0, inserted);
  return { nodes: out, insertedIndex: insertAt };
}

/** Extracts a crisp transparent PNG cutout using exact Figma-style cubic Bezier CutoutNodes */
export async function cutoutImageBezier(
  src: string,
  normNodes: CutoutNode[],
  options: CutoutOptions = {}
): Promise<{ dataUrl: string; width: number; height: number } | null> {
  if (normNodes.length < 3) return null;
  const img = await loadImg(src);
  if (!img || img.naturalWidth === 0 || img.naturalHeight === 0) return null;

  const { flippedX = false, featherPx = 2, stickerBorder = false } = options;
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;

  const pxNodes: CutoutNode[] = normNodes.map((nd) => ({
    x: nd.x * iw,
    y: nd.y * ih,
    hIn: nd.hIn ? [nd.hIn[0] * iw, nd.hIn[1] * ih] : [0, 0],
    hOut: nd.hOut ? [nd.hOut[0] * iw, nd.hOut[1] * ih] : [0, 0],
    mode: nd.mode,
  }));

  // Sample true cubic curve bounds so outward-curved arcs are never clipped
  let minX = iw;
  let minY = ih;
  let maxX = 0;
  let maxY = 0;
  for (let i = 0; i < pxNodes.length; i++) {
    const a = pxNodes[i];
    const b = pxNodes[(i + 1) % pxNodes.length];
    for (let s = 0; s <= 16; s++) {
      const [bx, by] = evalCubicBezier(a, b, s / 16);
      const cx = Math.max(0, Math.min(iw, bx));
      const cy = Math.max(0, Math.min(ih, by));
      if (cx < minX) minX = cx;
      if (cx > maxX) maxX = cx;
      if (cy < minY) minY = cy;
      if (cy > maxY) maxY = cy;
    }
  }

  const feather = Math.max(0, Math.min(12, featherPx));
  const pad = Math.ceil(feather * 2) + 2;
  const cropMinX = Math.max(0, Math.floor(minX) - pad);
  const cropMinY = Math.max(0, Math.floor(minY) - pad);
  const cropMaxX = Math.min(iw, Math.ceil(maxX) + pad);
  const cropMaxY = Math.min(ih, Math.ceil(maxY) + pad);
  const cropW = Math.max(4, cropMaxX - cropMinX);
  const cropH = Math.max(4, cropMaxY - cropMinY);

  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = cropW;
  maskCanvas.height = cropH;
  const mCtx = maskCanvas.getContext('2d');
  if (!mCtx) return null;

  mCtx.save();
  if (feather > 0) mCtx.filter = `blur(${feather}px)`;
  mCtx.fillStyle = '#000000';
  mCtx.beginPath();
  mCtx.moveTo(pxNodes[0].x - cropMinX, pxNodes[0].y - cropMinY);
  for (let i = 0; i < pxNodes.length; i++) {
    const a = pxNodes[i];
    const b = pxNodes[(i + 1) % pxNodes.length];
    const cp1x = a.x + (a.hOut?.[0] ?? 0) - cropMinX;
    const cp1y = a.y + (a.hOut?.[1] ?? 0) - cropMinY;
    const cp2x = b.x + (b.hIn?.[0] ?? 0) - cropMinX;
    const cp2y = b.y + (b.hIn?.[1] ?? 0) - cropMinY;
    mCtx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, b.x - cropMinX, b.y - cropMinY);
  }
  mCtx.closePath();
  mCtx.fill();
  mCtx.restore();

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
