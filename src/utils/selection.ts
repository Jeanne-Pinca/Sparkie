import polygonClipping from 'polygon-clipping';
import type { LassoMode, SelectionRegion } from '../types/canvas';

/** Cleans raw lasso points into a closed valid Ring for boolean operations */
function toClosedRing(points: [number, number][]): [number, number][] {
  const cleaned: [number, number][] = [];
  for (const [x, y] of points) {
    const rx = Math.round(x * 10) / 10;
    const ry = Math.round(y * 10) / 10;
    const prev = cleaned[cleaned.length - 1];
    if (!prev || Math.hypot(rx - prev[0], ry - prev[1]) >= 0.5) {
      cleaned.push([rx, ry]);
    }
  }
  if (cleaned.length < 3) return [];
  const first = cleaned[0];
  const last = cleaned[cleaned.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) {
    cleaned.push([first[0], first[1]]);
  }
  return cleaned;
}

/**
 * Performs true Clip Studio Paint boolean selection operations:
 * - replace: starts a fresh selection
 * - add: merges (unions) overlapping shapes into one clean outer perimeter
 * - subtract: carves a clean bite out of the selection (even creating holes or splitting into 2!)
 */
export function combineSelection(
  current: SelectionRegion,
  rawPoints: [number, number][],
  mode: LassoMode
): SelectionRegion {
  const ring = toClosedRing(rawPoints);
  if (ring.length < 4) return current;

  try {
    // Self-union cleans any self-intersections in the user's hand-drawn lasso loop!
    const cleanNew = polygonClipping.union([[ring]]);
    if (cleanNew.length === 0) return current;

    if (mode === 'replace' || current.length === 0) {
      return mode === 'subtract' ? [] : cleanNew;
    }

    if (mode === 'add') {
      return polygonClipping.union(current, cleanNew);
    }

    return polygonClipping.difference(current, cleanNew);
  } catch {
    if (mode === 'replace') return [[ring]];
    return current;
  }
}

export function translateSelection(
  region: SelectionRegion,
  dx: number,
  dy: number
): SelectionRegion {
  return region.map((poly) =>
    poly.map((ring) => ring.map(([x, y]) => [x + dx, y + dy] as [number, number]))
  );
}

export function getSelectionBounds(
  region: SelectionRegion
): { minX: number; minY: number; maxX: number; maxY: number; width: number; height: number } | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let hasPoint = false;

  for (const poly of region) {
    for (const ring of poly) {
      for (const [x, y] of ring) {
        hasPoint = true;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (!hasPoint) return null;
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}

/** Converts a MultiPolygon selection into a single SVG path string (use with fillRule="evenodd") */
export function selectionToSvgPath(region: SelectionRegion): string {
  const parts: string[] = [];
  for (const poly of region) {
    for (const ring of poly) {
      if (ring.length < 3) continue;
      parts.push(`M ${ring[0][0]} ${ring[0][1]}`);
      for (let i = 1; i < ring.length; i++) {
        parts.push(`L ${ring[i][0]} ${ring[i][1]}`);
      }
      parts.push('Z');
    }
  }
  return parts.join(' ');
}

/** Traces all polygons & holes onto a Canvas 2D context for ctx.clip('evenodd') or ctx.fill('evenodd') */
export function traceSelectionPath(ctx: CanvasRenderingContext2D, region: SelectionRegion): void {
  ctx.beginPath();
  for (const poly of region) {
    for (const ring of poly) {
      if (ring.length < 3) continue;
      ctx.moveTo(ring[0][0], ring[0][1]);
      for (let i = 1; i < ring.length; i++) {
        ctx.lineTo(ring[i][0], ring[i][1]);
      }
      ctx.closePath();
    }
  }
}
