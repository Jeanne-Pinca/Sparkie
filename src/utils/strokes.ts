import type { BrushType, StrokeItem, StrokePoint } from '../types/canvas';
import { traceSelectionPath } from './selection';

const stampImageCache = new Map<string, HTMLImageElement>();

export function preloadStampImage(dataUrl: string, onLoad?: () => void): HTMLImageElement {
  const existing = stampImageCache.get(dataUrl);
  if (existing) return existing;
  const img = new Image();
  img.onload = () => onLoad?.();
  img.src = dataUrl;
  stampImageCache.set(dataUrl, img);
  return img;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2) || '00', 16);
  const g = parseInt(clean.slice(2, 4) || '00', 16);
  const b = parseInt(clean.slice(4, 6) || '00', 16);
  return [r, g, b];
}

/** Deterministic tiny hash for soft-pencil grain */
function grainNoise(seed: number): number {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

/** Smooth stylus pressure curve tailored for XP-Pen / Windows Ink */
export function shapePressure(raw: number): number {
  const clamped = Math.min(1, Math.max(0.06, raw));
  return Math.pow(clamped, 0.85);
}

/**
 * GPU-cached 64x64 Soft Round Brush tip stamps keyed by (color + hardness).
 * Stamping a cached offscreen canvas via ctx.drawImage is ~50x faster than creating
 * radial gradients per dab!
 */
const softTipCache = new Map<string, HTMLCanvasElement>();

function getSoftBrushTip(color: string, hardness: number): HTMLCanvasElement {
  const hBucket = Math.round(hardness * 20) / 20;
  const key = `${color.toUpperCase()}_${hBucket.toFixed(2)}`;
  const cached = softTipCache.get(key);
  if (cached) return cached;

  // Keep cache bounded
  if (softTipCache.size > 40) {
    const firstKey = softTipCache.keys().next().value;
    if (firstKey) softTipCache.delete(firstKey);
  }

  const size = 64;
  const half = size / 2;
  const tip = document.createElement('canvas');
  tip.width = size;
  tip.height = size;
  const tCtx = tip.getContext('2d');
  if (tCtx) {
    const [r, g, b] = hexToRgb(color);
    const hStop = Math.min(0.95, Math.max(0, hBucket * 0.92));
    const grad = tCtx.createRadialGradient(half, half, half * hStop, half, half, half);
    grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 1)`);
    grad.addColorStop(0.65, `rgba(${r}, ${g}, ${b}, 0.35)`);
    grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
    tCtx.fillStyle = grad;
    tCtx.fillRect(0, 0, size, size);
  }
  softTipCache.set(key, tip);
  return tip;
}

function evalQuad(p0: StrokePoint, ctrl: StrokePoint, p2: StrokePoint, t: number): StrokePoint {
  const mt = 1 - t;
  return [
    mt * mt * p0[0] + 2 * mt * t * ctrl[0] + t * t * p2[0],
    mt * mt * p0[1] + 2 * mt * t * ctrl[1] + t * t * p2[1],
    mt * mt * p0[2] + 2 * mt * t * ctrl[2] + t * t * p2[2],
  ];
}

/**
 * Ultra-fast CSP-style Ballpoint Pen segment:
 * Uses GPU-accelerated round-cap quadratic curve strokes instead of hundreds of arc() calls (~30x faster!).
 * Always rounded ends, zero sharp edges, smooth XP-Pen pressure width & ink density.
 */
export function drawBallpointSegment(
  ctx: CanvasRenderingContext2D,
  color: string,
  size: number,
  opacity: number,
  isPen: boolean | undefined,
  p0: StrokePoint,
  p1: StrokePoint,
  p2?: StrokePoint
): void {
  const start: StrokePoint = p2
    ? [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2]
    : p0;
  const end: StrokePoint = p2
    ? [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2, (p1[2] + p2[2]) / 2]
    : p1;

  const avgP = isPen ? shapePressure((start[2] + p1[2] + end[2]) / 3) : 0.78;
  const width = Math.max(1.2, size * (0.42 + avgP * 0.58));

  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = Math.min(1, (0.55 + avgP * 0.45) * opacity);

  ctx.beginPath();
  ctx.moveTo(start[0], start[1]);
  if (p2) {
    ctx.quadraticCurveTo(p1[0], p1[1], end[0], end[1]);
  } else {
    ctx.lineTo(end[0], end[1]);
  }
  ctx.stroke();
}

/**
 * Fast textured soft-graphite pencil segment.
 */
export function drawPencilSegment(
  ctx: CanvasRenderingContext2D,
  color: string,
  size: number,
  opacity: number,
  isPen: boolean | undefined,
  p0: StrokePoint,
  p1: StrokePoint,
  segIndex: number
): void {
  const [x0, y0, pr0] = p0;
  const [x1, y1, pr1] = p1;
  const dist = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.max(1, Math.floor(dist / 2.2));
  ctx.fillStyle = color;

  for (let s = 0; s < steps; s++) {
    const t = s / steps;
    const px = x0 + (x1 - x0) * t;
    const py = y0 + (y1 - y0) * t;
    const pressure = isPen ? shapePressure(pr0 + (pr1 - pr0) * t) : 0.65;
    const spread = Math.max(1.8, size * (0.45 + pressure * 0.65));
    const grains = Math.max(2, Math.round(2.5 + pressure * 3.5));
    for (let g = 0; g < grains; g++) {
      const seed = segIndex * 31 + s * 7 + g * 13;
      const ox = (grainNoise(seed) - 0.5) * spread;
      const oy = (grainNoise(seed + 1) - 0.5) * spread;
      const baseAlpha = Math.min(0.68, (0.1 + grainNoise(seed + 2) * 0.28) * (0.35 + pressure * 1.1));
      ctx.globalAlpha = baseAlpha * opacity;
      ctx.fillRect(px + ox, py + oy, 1.45, 1.45);
    }
  }
}

/**
 * Ultra-fast CSP-style Soft Round Brush using GPU-cached brush tip stamps (~50x faster!).
 */
export function drawSoftBrushSegment(
  ctx: CanvasRenderingContext2D,
  color: string,
  size: number,
  opacity: number,
  hardness: number,
  isPen: boolean | undefined,
  p0: StrokePoint,
  p1: StrokePoint,
  p2?: StrokePoint
): void {
  const start: StrokePoint = p2
    ? [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2]
    : p0;
  const end: StrokePoint = p2
    ? [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2, (p1[2] + p2[2]) / 2]
    : p1;

  const baseRadius = Math.max(2.5, size * 0.65);
  const dist = p2
    ? Math.hypot(p1[0] - start[0], p1[1] - start[1]) + Math.hypot(end[0] - p1[0], end[1] - p1[1])
    : Math.hypot(end[0] - start[0], end[1] - start[1]);

  const spacing = Math.max(1.6, baseRadius * 0.28);
  const steps = Math.max(1, Math.ceil(dist / spacing));
  const tip = getSoftBrushTip(color, hardness);

  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const [px, py, rawP] = p2
      ? evalQuad(start, p1, end, t)
      : [
          start[0] + (end[0] - start[0]) * t,
          start[1] + (end[1] - start[1]) * t,
          start[2] + (end[2] - start[2]) * t,
        ];
    const p = Math.min(1, Math.max(0.02, isPen ? rawP : 0.72));
    const radius = Math.max(1.4, baseRadius * (0.2 + p * 0.8));
    // Strong quadratic-plus opacity pressure curve (p^2.3) so light XP-Pen strokes are whisper-sheer
    // and firm presses build up rich full opacity!
    const opacityCurve = Math.pow(p, 2.3);
    ctx.globalAlpha = Math.min(0.68, (0.004 + opacityCurve * 0.45) * (0.6 + hardness * 0.4) * opacity);
    ctx.drawImage(tip, px - radius, py - radius, radius * 2, radius * 2);
  }
}

export function drawEraserSegment(
  ctx: CanvasRenderingContext2D,
  size: number,
  p0: StrokePoint,
  p1: StrokePoint
): void {
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.strokeStyle = 'rgba(0,0,0,1)';
  ctx.lineWidth = Math.max(4, size);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(p0[0], p0[1]);
  ctx.lineTo(p1[0], p1[1]);
  ctx.stroke();
  ctx.restore();
}

export function getBrushCursorDiameter(brush: BrushType | 'eraser', size: number): number {
  if (brush === 'eraser') return Math.max(6, size);
  if (brush === 'highlighter') return Math.max(12, size * 2.6);
  if (brush === 'soft') return Math.max(6, size * 1.25);
  return Math.max(4, size);
}

function traceSmoothSpline(ctx: CanvasRenderingContext2D, points: StrokePoint[]): void {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  if (points.length === 2) {
    ctx.lineTo(points[1][0], points[1][1]);
    return;
  }
  for (let i = 1; i < points.length - 1; i++) {
    const midX = (points[i][0] + points[i + 1][0]) / 2;
    const midY = (points[i][1] + points[i + 1][1]) / 2;
    ctx.quadraticCurveTo(points[i][0], points[i][1], midX, midY);
  }
  const last = points[points.length - 1];
  ctx.lineTo(last[0], last[1]);
}

export function renderStroke(
  ctx: CanvasRenderingContext2D,
  stroke: StrokeItem,
  _useCache = true,
  onAsyncImageReady?: () => void
): void {
  const { brush, size, points, isPen, isEraser, region, clipRegion, stamp } = stroke;
  const color = isEraser ? '#000000' : stroke.color;
  const opacity = stroke.opacity ?? 1;

  if (brush === 'pixelStamp') {
    if (!stamp) return;
    const img = preloadStampImage(stamp.dataUrl, onAsyncImageReady);
    if (!img.complete || img.naturalWidth === 0) return;
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.drawImage(img, stamp.x, stamp.y, stamp.width, stamp.height);
    ctx.restore();
    return;
  }

  if (brush === 'lassoFill') {
    if (!region || region.length === 0) return;
    ctx.save();
    if (isEraser) ctx.globalCompositeOperation = 'destination-out';
    ctx.globalAlpha = opacity;
    ctx.fillStyle = color;
    traceSelectionPath(ctx, region);
    ctx.fill('evenodd');
    ctx.restore();
    return;
  }

  if (points.length === 0) return;

  ctx.save();

  // CSP Clipped Drawing: if stroke was drawn while a lasso selection was active, clip strictly inside!
  if (clipRegion && clipRegion.length > 0) {
    traceSelectionPath(ctx, clipRegion);
    ctx.clip('evenodd');
  }

  if (isEraser) {
    ctx.globalCompositeOperation = 'destination-out';
  }

  if (brush === 'fountain') {
    if (points.length === 1) {
      drawBallpointSegment(ctx, color, size, opacity, isPen, points[0], points[0]);
    } else if (points.length === 2) {
      drawBallpointSegment(ctx, color, size, opacity, isPen, points[0], points[1]);
    } else {
      for (let i = 2; i < points.length; i++) {
        drawBallpointSegment(ctx, color, size, opacity, isPen, points[i - 2], points[i - 1], points[i]);
      }
    }
  } else if (brush === 'highlighter') {
    ctx.globalAlpha = 0.28 * opacity;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(12, size * 2.6);
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'round';
    traceSmoothSpline(ctx, points);
    ctx.stroke();
  } else if (brush === 'dotted') {
    ctx.globalAlpha = opacity;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2.2, size * 0.65);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.setLineDash([0.1, Math.max(8, size * 2.2)]);
    traceSmoothSpline(ctx, points);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (brush === 'pencil') {
    for (let i = 1; i < points.length; i++) {
      drawPencilSegment(ctx, color, size, opacity, isPen, points[i - 1], points[i], i);
    }
  } else if (brush === 'soft') {
    const hardness = stroke.hardness ?? 0.4;
    if (points.length === 1) {
      drawSoftBrushSegment(ctx, color, size, opacity, hardness, isPen, points[0], points[0]);
    } else if (points.length === 2) {
      drawSoftBrushSegment(ctx, color, size, opacity, hardness, isPen, points[0], points[1]);
    } else {
      for (let i = 2; i < points.length; i++) {
        drawSoftBrushSegment(
          ctx,
          color,
          size,
          opacity,
          hardness,
          isPen,
          points[i - 2],
          points[i - 1],
          points[i]
        );
      }
    }
  }

  ctx.restore();
}

export function hitTestStroke(stroke: StrokeItem, wx: number, wy: number, threshold = 14): boolean {
  if (stroke.isEraser) return false;
  for (let i = 0; i < stroke.points.length; i++) {
    const [px, py]: StrokePoint = stroke.points[i];
    if (Math.hypot(px - wx, py - wy) <= threshold) {
      return true;
    }
  }
  return false;
}
