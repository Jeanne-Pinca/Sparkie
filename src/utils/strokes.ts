import { getStroke } from 'perfect-freehand';
import type { BrushType, StrokeItem, StrokePoint } from '../types/canvas';

const ballpointPathCache = new WeakMap<StrokeItem, Path2D>();
const softPathCache = new WeakMap<StrokeItem, Path2D>();

function getSvgPathFromStroke(points: number[][]): Path2D {
  const path = new Path2D();
  if (!points.length) return path;

  const [first, ...rest] = points;
  path.moveTo(first[0], first[1]);
  for (let i = 0; i < rest.length; i++) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[(i + 1) % points.length];
    path.quadraticCurveTo(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
  }
  path.closePath();
  return path;
}

/** Deterministic tiny hash for soft-pencil grain so strokes match identically between live & committed layers */
function grainNoise(seed: number): number {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

/** Smooth stylus pressure curve tailored for XP-Pen / Windows Ink */
export function shapePressure(raw: number): number {
  const clamped = Math.min(1, Math.max(0.08, raw));
  return Math.pow(clamped, 0.85);
}

/**
 * Draws a single incremental pencil segment (O(1) per pointer event for zero-lag CSP feel).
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
  const steps = Math.max(1, Math.floor(dist / 1.4));
  ctx.fillStyle = color;

  for (let s = 0; s < steps; s++) {
    const t = s / steps;
    const px = x0 + (x1 - x0) * t;
    const py = y0 + (y1 - y0) * t;
    const pressure = isPen ? shapePressure(pr0 + (pr1 - pr0) * t) : 0.65;
    const spread = Math.max(1.8, size * (0.45 + pressure * 0.65));
    const grains = Math.max(3, Math.round(4 + pressure * 5));
    for (let g = 0; g < grains; g++) {
      const seed = segIndex * 31 + s * 7 + g * 13;
      const ox = (grainNoise(seed) - 0.5) * spread;
      const oy = (grainNoise(seed + 1) - 0.5) * spread;
      const baseAlpha = Math.min(0.65, (0.08 + grainNoise(seed + 2) * 0.24) * (0.35 + pressure * 1.1));
      ctx.globalAlpha = baseAlpha * opacity;
      ctx.fillRect(px + ox, py + oy, 1.35, 1.35);
    }
  }
}

/**
 * Draws a single incremental precise eraser segment (O(1) destination-out on static canvas).
 */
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

/**
 * Returns the visual diameter in world px for the CSP-style circle brush cursor.
 */
export function getBrushCursorDiameter(brush: BrushType | 'eraser', size: number): number {
  if (brush === 'eraser') return Math.max(6, size);
  if (brush === 'highlighter') return Math.max(12, size * 2.6);
  if (brush === 'soft') return Math.max(6, size * 1.25);
  return Math.max(4, size);
}

/** Traces a silky quadratic midpoint spline through all stroke points */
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

export function renderStroke(ctx: CanvasRenderingContext2D, stroke: StrokeItem, useCache = true): void {
  const { brush, color, size, points, isPen, isEraser } = stroke;
  const opacity = stroke.opacity ?? 1;
  if (points.length === 0) return;

  ctx.save();

  // Precise Eraser or CSP 'C' Transparent Pen
  if (isEraser) {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.globalAlpha = opacity;
    ctx.strokeStyle = 'rgba(0,0,0,1)';
    ctx.lineWidth = brush === 'highlighter' ? Math.max(12, size * 2.6) : Math.max(4, size);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    traceSmoothSpline(ctx, points);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (brush === 'fountain') {
    // Silky CSP-style Ballpoint Pen: crisp, smooth, natural gentle pressure variation
    let path = useCache ? ballpointPathCache.get(stroke) : undefined;
    if (!path) {
      const shapedPoints: StrokePoint[] = isPen
        ? points.map(([x, y, p]) => [x, y, 0.35 + shapePressure(p) * 0.65])
        : points;

      const outline = getStroke(shapedPoints, {
        size: Math.max(2, size),
        thinning: isPen ? 0.38 : 0.24,
        smoothing: 0.72,
        streamline: 0.58,
        easing: (t) => t,
        simulatePressure: !isPen,
        start: { cap: true, taper: 0 },
        end: { cap: true, taper: Math.min(8, size * 0.35) },
      });
      path = getSvgPathFromStroke(outline);
      if (useCache) ballpointPathCache.set(stroke, path);
    }
    ctx.globalAlpha = opacity;
    ctx.fillStyle = color;
    ctx.fill(path);
  } else if (brush === 'highlighter') {
    ctx.globalAlpha = 0.28 * opacity;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(12, size * 2.6);
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'round';
    traceSmoothSpline(ctx, points);
    ctx.stroke();
  } else if (brush === 'dotted') {
    // Aesthetic Journal Dotted Line: crisp uniform round dots along a smooth Bezier spline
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
    // CSP-style Soft Pen: smooth unified pressure-tapered core with feathered low-hardness edge (zero blotching!)
    let path = useCache ? softPathCache.get(stroke) : undefined;
    if (!path) {
      const shapedPoints: StrokePoint[] = isPen
        ? points.map(([x, y, p]) => [x, y, 0.2 + shapePressure(p) * 0.8])
        : points;

      const outline = getStroke(shapedPoints, {
        size: Math.max(3, size * 1.05),
        thinning: isPen ? 0.55 : 0.35,
        smoothing: 0.72,
        streamline: 0.55,
        easing: (t) => t,
        simulatePressure: !isPen,
        start: { cap: true, taper: isPen ? 0 : size * 0.4 },
        end: { cap: true, taper: isPen ? 0 : size * 0.6 },
      });
      path = getSvgPathFromStroke(outline);
      if (useCache) softPathCache.set(stroke, path);
    }
    ctx.globalAlpha = opacity * 0.92;
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = Math.max(2.5, size * 0.55);
    ctx.fill(path);
    ctx.shadowBlur = 0;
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
