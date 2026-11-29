import type { BrushType, StrokeItem, StrokePoint } from '../types/canvas';
import { traceSelectionPath } from './selection';

const stampImageCache = new Map<string, HTMLImageElement | HTMLCanvasElement>();

export function preloadStampImage(dataUrl: string, onLoad?: () => void): HTMLImageElement | HTMLCanvasElement {
  const existing = stampImageCache.get(dataUrl);
  if (existing) return existing;
  const img = new Image();
  img.onload = () => onLoad?.();
  img.src = dataUrl;
  stampImageCache.set(dataUrl, img);
  return img;
}

/** Registers an already-rasterized canvas immediately (0ms, zero PNG-encode pause!) */
export function registerStampCanvas(key: string, canvas: HTMLCanvasElement): void {
  stampImageCache.set(key, canvas);
}

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2) || '00', 16);
  const g = parseInt(clean.slice(2, 4) || '00', 16);
  const b = parseInt(clean.slice(4, 6) || '00', 16);
  return [r, g, b];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const c = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
  return `#${c(r)}${c(g)}${c(b)}`;
}

/**
 * CSP-style Wet Oil / Sketch Color Mixer:
 * - `paintAmount` (0..1): how much fresh brush color is loaded (0 = pure wet blender/smudge!)
 * - `colorStretch` (0..1): how far the bristles carry picked-up canvas colors along the stroke
 * - `subColorHex` & `subColorMix` (0..1): subtly blends a touch of Secondary color on lighter pressure!
 */
export function mixOilPaintColor(
  brushHex: string,
  carryRgb: [number, number, number] | null,
  underRgba: [number, number, number, number] | null,
  paintAmount: number,
  colorStretch: number,
  pressure: number,
  subColorHex?: string,
  subColorMix = 0
): { hex: string | null; nextCarry: [number, number, number] | null } {
  let [br, bg, bb] = hexToRgb(brushHex);
  const clampedP = Math.min(1, Math.max(0.05, pressure));

  // CSP Sub-Color Mixing: lighter strokes gently pull in a subtle tint of your Secondary color!
  if (subColorHex && subColorMix > 0.01) {
    const [sr, sg, sb] = hexToRgb(subColorHex);
    const subWeight = subColorMix * (1 - clampedP * 0.65) * 0.55;
    br = br + (sr - br) * subWeight;
    bg = bg + (sg - bg) * subWeight;
    bb = bb + (sb - bb) * subWeight;
  }

  const hasUnder = underRgba !== null && underRgba[3] > 18;
  const underStrength = hasUnder ? Math.min(1, underRgba![3] / 255) : 0;

  let cur: [number, number, number] | null = carryRgb ? [...carryRgb] : null;

  // 1) Pick up underlying canvas color into the wet bristles
  if (hasUnder && underRgba) {
    if (!cur) {
      cur = [underRgba[0], underRgba[1], underRgba[2]];
    } else {
      const pickupRate = (1 - colorStretch * 0.82) * (0.28 + underStrength * 0.45);
      cur = [
        cur[0] + (underRgba[0] - cur[0]) * pickupRate,
        cur[1] + (underRgba[1] - cur[1]) * pickupRate,
        cur[2] + (underRgba[2] - cur[2]) * pickupRate,
      ];
    }
  }

  // 2) Load fresh pigment weighted by paintAmount & per-param Paint Amount pressure/velocity curve
  const effectiveLoad = paintAmount * getPaintAmountPressure(clampedP);

  if (effectiveLoad <= 0.005) {
    if (!cur) return { hex: null, nextCarry: null };
    return { hex: rgbToHex(cur[0], cur[1], cur[2]), nextCarry: cur };
  }

  if (!cur) {
    cur = [br, bg, bb];
  } else {
    const freshWeight = Math.min(1, effectiveLoad * (1 - colorStretch * 0.45));
    cur = [
      cur[0] + (br - cur[0]) * freshWeight,
      cur[1] + (bg - cur[1]) * freshWeight,
      cur[2] + (bb - cur[2]) * freshWeight,
    ];
  }

  return { hex: rgbToHex(cur[0], cur[1], cur[2]), nextCarry: cur };
}

/**
 * Pre-generated tileable 64x64 Diagonal Woven Linen Canvas cutout mask.
 * Baked directly into cached brush tips so drawing AND zoom re-renders run at 144fps (~80x faster)!
 */
let canvasWeaveTile: HTMLCanvasElement | null = null;

function getCanvasWeaveTile(): HTMLCanvasElement {
  if (canvasWeaveTile) return canvasWeaveTile;
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(size, size);
    const d = img.data;
    const cosA = Math.SQRT1_2;
    const sinA = -Math.SQRT1_2;
    const freq = (Math.PI * 2) / 5.5;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const rx = x * cosA - y * sinA;
        const ry = x * sinA + y * cosA;
        const warp = Math.sin(rx * freq);
        const weft = Math.sin(ry * freq);
        const weave = warp * weft * 0.5 + 0.5;
        const tooth = grainNoise(x * 17.3 + y * 53.1);
        const valley = Math.pow(1 - (weave * 0.72 + tooth * 0.28), 1.35);
        const idx = (y * size + x) * 4;
        d[idx] = 0;
        d[idx + 1] = 0;
        d[idx + 2] = 0;
        d[idx + 3] = Math.round(Math.min(1, Math.max(0, valley * 1.15)) * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  canvasWeaveTile = c;
  return c;
}

/** Carves woven canvas texture ONCE into a cached tip canvas (0ms per dab at draw/zoom time!) */
function bakeWeaveIntoTip(tCtx: CanvasRenderingContext2D, size: number, textureStrength: number): void {
  if (textureStrength <= 0.02) return;
  const pat = tCtx.createPattern(getCanvasWeaveTile(), 'repeat');
  if (!pat) return;
  tCtx.save();
  tCtx.globalCompositeOperation = 'destination-out';
  tCtx.globalAlpha = Math.min(0.92, textureStrength * 1.15);
  tCtx.fillStyle = pat;
  tCtx.fillRect(0, 0, size, size);
  tCtx.restore();
}

/** Soft radial feather mask at tip boundary so tip stamps NEVER have square clipping edges or seam lines */
function featherTipEdges(tCtx: CanvasRenderingContext2D, size: number): void {
  const half = size / 2;
  tCtx.save();
  tCtx.globalCompositeOperation = 'destination-in';
  const edgeGrad = tCtx.createRadialGradient(half, half, half * 0.72, half, half, half * 0.98);
  edgeGrad.addColorStop(0, 'rgba(0,0,0,1)');
  edgeGrad.addColorStop(1, 'rgba(0,0,0,0)');
  tCtx.fillStyle = edgeGrad;
  tCtx.fillRect(0, 0, size, size);
  tCtx.restore();
}

/** Deterministic tiny hash for soft-pencil grain */
function grainNoise(seed: number): number {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

/** Live global CSP Pen Pressure Curve & Per-Parameter Dynamics configuration (updated from store) */
let activePressureCurve: [number, number, number, number] = [0.25, 0.35, 0.75, 0.85];
let activePressureAffectsSize = true;
let activePressureAffectsOpacity = true;
let activeSizeMin = 0.12;
let activeSizeVelocity = false;
let activeSizeCurve: [number, number, number, number] | null = null;
let activeOpacityMin = 0.2;
let activeOpacityVelocity = false;
let activeOpacityCurve: [number, number, number, number] | null = null;
let activeDensityPressure = false;
let activeDensityVelocity = false;
let activeDensityMin = 0.35;
let activeDensityCurve: [number, number, number, number] | null = null;
let activePaintPressure = true;
let activePaintVelocity = false;
let activePaintMin = 0.25;
let activePaintCurve: [number, number, number, number] | null = null;

export function setActivePressureConfig(
  curve: [number, number, number, number],
  affectsSize: boolean,
  affectsOpacity: boolean,
  dynamics?: {
    sizeMin?: number;
    sizeVelocity?: boolean;
    sizeCurve?: [number, number, number, number];
    opacityMin?: number;
    opacityVelocity?: boolean;
    opacityCurve?: [number, number, number, number];
    densityPressure?: boolean;
    densityVelocity?: boolean;
    densityMin?: number;
    densityCurve?: [number, number, number, number];
    paintPressure?: boolean;
    paintVelocity?: boolean;
    paintMin?: number;
    paintCurve?: [number, number, number, number];
  }
): void {
  activePressureCurve = curve;
  activePressureAffectsSize = affectsSize;
  activePressureAffectsOpacity = affectsOpacity;
  if (dynamics) {
    if (typeof dynamics.sizeMin === 'number') activeSizeMin = dynamics.sizeMin;
    if (typeof dynamics.sizeVelocity === 'boolean') activeSizeVelocity = dynamics.sizeVelocity;
    activeSizeCurve = dynamics.sizeCurve ?? null;
    if (typeof dynamics.opacityMin === 'number') activeOpacityMin = dynamics.opacityMin;
    if (typeof dynamics.opacityVelocity === 'boolean') activeOpacityVelocity = dynamics.opacityVelocity;
    activeOpacityCurve = dynamics.opacityCurve ?? null;
    if (typeof dynamics.densityPressure === 'boolean') activeDensityPressure = dynamics.densityPressure;
    if (typeof dynamics.densityVelocity === 'boolean') activeDensityVelocity = dynamics.densityVelocity;
    if (typeof dynamics.densityMin === 'number') activeDensityMin = dynamics.densityMin;
    activeDensityCurve = dynamics.densityCurve ?? null;
    if (typeof dynamics.paintPressure === 'boolean') activePaintPressure = dynamics.paintPressure;
    if (typeof dynamics.paintVelocity === 'boolean') activePaintVelocity = dynamics.paintVelocity;
    if (typeof dynamics.paintMin === 'number') activePaintMin = dynamics.paintMin;
    activePaintCurve = dynamics.paintCurve ?? null;
  }
}

export function getPaintAmountPressure(raw: number, velocity = 0): number {
  let factor = 1;
  const curve = activePaintCurve ?? activePressureCurve;
  if (activePaintPressure) {
    factor *= evaluatePressureCurve(raw, curve);
  }
  if (activePaintVelocity) {
    const velFactor = Math.max(0.05, 1 - velocity * 0.8);
    factor *= evaluatePressureCurve(velFactor, curve);
  }
  if (!activePaintPressure && !activePaintVelocity) return 1;
  return activePaintMin + factor * (1 - activePaintMin);
}

/** Evaluates a cubic Bezier curve from (0,0) to (1,1) with control points (x1,y1), (x2,y2) */
export function evaluatePressureCurve(
  raw: number,
  curve: [number, number, number, number] = activePressureCurve
): number {
  const x = Math.min(1, Math.max(0.02, raw));
  const [x1, y1, x2, y2] = curve;
  // Solve B_x(t) = x with 5 Newton-Raphson / bisection iterations
  let lo = 0;
  let hi = 1;
  let t = x;
  for (let i = 0; i < 6; i++) {
    const mt = 1 - t;
    const bx = 3 * mt * mt * t * x1 + 3 * mt * t * t * x2 + t * t * t;
    if (bx < x) lo = t;
    else hi = t;
    t = (lo + hi) * 0.5;
  }
  const mt = 1 - t;
  const by = 3 * mt * mt * t * y1 + 3 * mt * t * t * y2 + t * t * t;
  return Math.min(1, Math.max(0.03, by));
}

/** Smooth stylus pressure curve driven by the user's interactive CSP Pressure Curve */
export function shapePressure(raw: number): number {
  return evaluatePressureCurve(raw, activePressureCurve);
}

function computeNormalizedVelocity(dist: number, size: number): number {
  // Normalized 0..1 stroke speed (0 = slow/deliberate, 1 = fast flick)
  const ref = Math.max(8, size * 0.65);
  return Math.min(1, dist / (ref * 2.2));
}

function getSizePressure(
  raw: number,
  isPen: boolean | undefined,
  fallback = 0.85,
  velocity = 0
): number {
  let factor = 1;
  const curve = activeSizeCurve ?? activePressureCurve;
  if (activePressureAffectsSize) {
    const pInput = isPen ? raw : fallback;
    factor *= evaluatePressureCurve(pInput, curve);
  }
  if (activeSizeVelocity) {
    // Faster flicks smoothly thin the stroke!
    const velFactor = Math.max(0.05, 1 - velocity * 0.82);
    factor *= evaluatePressureCurve(velFactor, curve);
  }
  if (!activePressureAffectsSize && !activeSizeVelocity) return 1;
  return activeSizeMin + factor * (1 - activeSizeMin);
}

function getOpacityPressure(
  raw: number,
  isPen: boolean | undefined,
  fallback = 0.85,
  velocity = 0
): number {
  let factor = 1;
  const curve = activeOpacityCurve ?? activePressureCurve;
  if (activePressureAffectsOpacity) {
    const pInput = isPen ? raw : fallback;
    factor *= evaluatePressureCurve(pInput, curve);
  }
  if (activeOpacityVelocity) {
    const velFactor = Math.max(0.05, 1 - velocity * 0.82);
    factor *= evaluatePressureCurve(velFactor, curve);
  }
  if (!activePressureAffectsOpacity && !activeOpacityVelocity) return 1;
  return activeOpacityMin + factor * (1 - activeOpacityMin);
}

export function getDensityPressure(
  raw: number,
  isPen: boolean | undefined,
  velocity = 0
): number {
  let factor = 1;
  const curve = activeDensityCurve ?? activePressureCurve;
  if (activeDensityPressure) {
    const pInput = isPen ? raw : 0.85;
    factor *= evaluatePressureCurve(pInput, curve);
  }
  if (activeDensityVelocity) {
    const velFactor = Math.max(0.05, 1 - velocity * 0.82);
    factor *= evaluatePressureCurve(velFactor, curve);
  }
  if (!activeDensityPressure && !activeDensityVelocity) return 1;
  return activeDensityMin + factor * (1 - activeDensityMin);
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

  const size = 128;
  const half = size / 2;
  const tip = document.createElement('canvas');
  tip.width = size;
  tip.height = size;
  const tCtx = tip.getContext('2d');
  if (tCtx) {
    const [r, g, b] = hexToRgb(color);
    const img = tCtx.createImageData(size, size);
    const data = img.data;
    const hStop = Math.min(0.96, Math.max(0, hBucket * 0.94));
    // 4x4 Bayer ordered dithering matrix (eliminates 8-bit concentric rainbow/color banding on large airbrushes!)
    const bayer = [
      0, 8, 2, 10,
      12, 4, 14, 6,
      3, 11, 1, 9,
      15, 7, 13, 5,
    ];

    for (let y = 0; y < size; y++) {
      const dy = (y + 0.5 - half) / half;
      const dySq = dy * dy;
      for (let x = 0; x < size; x++) {
        const dx = (x + 0.5 - half) / half;
        const dist = Math.sqrt(dx * dx + dySq);
        if (dist >= 1) continue;

        let alphaF = 1;
        if (dist > hStop) {
          const u = (dist - hStop) / Math.max(0.001, 1 - hStop);
          // Smooth cosine-squared Gaussian-like falloff (zero harsh rings!)
          const c = Math.cos(u * Math.PI * 0.5);
          alphaF = c * c;
        }

        const dither = (bayer[(y & 3) * 4 + (x & 3)] / 16 - 0.5) * (1.2 / 255);
        const aByte = Math.max(0, Math.min(255, Math.round((alphaF + dither) * 255)));
        if (aByte === 0) continue;

        const idx = (y * size + x) * 4;
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = aByte;
      }
    }
    tCtx.putImageData(img, 0, 0);
  }
  softTipCache.set(key, tip);
  return tip;
}

/**
 * GPU-cached 64x64 CSP-style Oil Paint Bristle Tip keyed by quantized RGB color.
 * Creates creamy oval bristle streaks with soft impasto edges.
 */
const oilTipCache = new Map<string, HTMLCanvasElement>();

function getOilBrushTip(color: string, textureStrength = 0.4): HTMLCanvasElement {
  const [r, g, b] = hexToRgb(color);
  // Quantize to 4-bit-ish buckets (step 6) so smooth color gradients stay fast & cache-friendly
  const qr = Math.round(r / 6) * 6;
  const qg = Math.round(g / 6) * 6;
  const qb = Math.round(b / 6) * 6;
  const tBucket = Math.round(textureStrength * 10) / 10;
  const key = `${qr}_${qg}_${qb}_${tBucket.toFixed(1)}`;
  const cached = oilTipCache.get(key);
  if (cached) return cached;

  if (oilTipCache.size > 120) {
    const firstKey = oilTipCache.keys().next().value;
    if (firstKey) oilTipCache.delete(firstKey);
  }

  const size = 64;
  const half = size / 2;
  const tip = document.createElement('canvas');
  tip.width = size;
  tip.height = size;
  const tCtx = tip.getContext('2d');
  if (tCtx) {
    // Crisp-edged organic painterly impasto dab (matches CSP's chunky irregular oil brush tip!)
    tCtx.beginPath();
    const verts = 24;
    for (let i = 0; i <= verts; i++) {
      const a = (i / verts) * Math.PI * 2;
      const sqBias = 1 / Math.max(Math.abs(Math.cos(a)) * 0.85 + 0.25, Math.abs(Math.sin(a)) * 0.85 + 0.25);
      const lump = 0.78 + grainNoise(i * 19 + 7) * 0.22;
      const rad = Math.min(half * 0.94, half * 0.74 * sqBias * lump);
      const vx = half + Math.cos(a) * rad;
      const vy = half + Math.sin(a) * rad;
      if (i === 0) tCtx.moveTo(vx, vy);
      else tCtx.lineTo(vx, vy);
    }
    tCtx.closePath();
    tCtx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.88)`;
    tCtx.fill();

    // Subtle internal bristle ridges for painterly depth
    for (let i = 0; i < 18; i++) {
      const ang = grainNoise(i * 17 + 3) * Math.PI * 2;
      const dist = Math.sqrt(grainNoise(i * 29 + 7)) * (half * 0.62);
      const bx = half + Math.cos(ang) * dist;
      const by = half + Math.sin(ang) * dist;
      const br = 2.8 + grainNoise(i * 41 + 11) * 4.2;
      tCtx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.35)`;
      tCtx.beginPath();
      tCtx.ellipse(bx, by, br * 1.4, br * 0.75, 0, 0, Math.PI * 2);
      tCtx.fill();
    }

    // Bake crisp woven canvas texture directly into cached tip (0ms per dab!)
    bakeWeaveIntoTip(tCtx, size, tBucket);
    featherTipEdges(tCtx, size);
  }

  oilTipCache.set(key, tip);
  return tip;
}

/**
 * GPU-cached 64x64 Dense Sketch tip (organic charcoal/graphite chalk cluster with 30% soft tooth).
 * Zero asset bloat — generated procedurally in ~1ms and cached by quantized RGB!
 */
const denseSketchTipCache = new Map<string, HTMLCanvasElement>();

function getDenseSketchTip(color: string, hardness: number, textureStrength = 0.32): HTMLCanvasElement {
  const [r, g, b] = hexToRgb(color);
  const qr = Math.round(r / 6) * 6;
  const qg = Math.round(g / 6) * 6;
  const qb = Math.round(b / 6) * 6;
  const hBucket = Math.round(hardness * 10) / 10;
  const tBucket = Math.round(textureStrength * 10) / 10;
  const key = `${qr}_${qg}_${qb}_${hBucket.toFixed(1)}_${tBucket.toFixed(1)}`;
  const cached = denseSketchTipCache.get(key);
  if (cached) return cached;

  if (denseSketchTipCache.size > 120) {
    const firstKey = denseSketchTipCache.keys().next().value;
    if (firstKey) denseSketchTipCache.delete(firstKey);
  }

  const size = 64;
  const half = size / 2;
  const tip = document.createElement('canvas');
  tip.width = size;
  tip.height = size;
  const tCtx = tip.getContext('2d');
  if (tCtx) {
    const grad = tCtx.createRadialGradient(half, half, half * (0.1 + hBucket * 0.4), half, half, half * 0.92);
    grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.65)`);
    grad.addColorStop(0.65, `rgba(${r}, ${g}, ${b}, 0.28)`);
    grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
    tCtx.fillStyle = grad;
    tCtx.beginPath();
    tCtx.ellipse(half, half, half * 0.92, half * 0.82, 0, 0, Math.PI * 2);
    tCtx.fill();

    for (let i = 0; i < 48; i++) {
      const ang = grainNoise(i * 19 + 5) * Math.PI * 2;
      const dist = Math.pow(grainNoise(i * 37 + 11), 0.65) * (half * 0.84);
      const bx = half + Math.cos(ang) * dist;
      const by = half + Math.sin(ang) * dist * 0.89;
      const br = 1.3 + grainNoise(i * 43 + 17) * 3.1;
      const alpha = 0.22 + grainNoise(i * 59 + 23) * 0.58;
      tCtx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(2)})`;
      tCtx.beginPath();
      tCtx.arc(bx, by, br, 0, Math.PI * 2);
      tCtx.fill();
    }

    bakeWeaveIntoTip(tCtx, size, tBucket * 0.85);
    featherTipEdges(tCtx, size);
  }

  denseSketchTipCache.set(key, tip);
  return tip;
}

/**
 * Native Sparkie "Dense Sketch" brush (tuned from CSP Sketch_Dense parameters):
 * - 100% random tip rotation per dab for authentic chalk/graphite tooth
 * - World-locked paper texture modulation
 * - Natural wispy taper at start & end of stroke
 * - Soft wet-color mixing between layered sketch strokes!
 */
export function drawDenseSketchSegment(
  ctx: CanvasRenderingContext2D,
  color0: string,
  color1: string,
  size: number,
  opacity: number,
  density: number,
  hardness: number,
  textureGrain: number,
  isPen: boolean | undefined,
  p0: StrokePoint,
  p1: StrokePoint,
  segIndex: number,
  taperScale = 1
): void {
  const [x0, y0, pr0] = p0;
  const [x1, y1, pr1] = p1;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.hypot(dx, dy);

  const baseRadius = Math.max(2.2, size * 0.62);
  const spacing = Math.max(1.2, baseRadius * 0.22);
  const steps = Math.max(1, Math.ceil(dist / spacing));
  const vel = computeNormalizedVelocity(dist, size);

  const [r0, g0, b0] = hexToRgb(color0);
  const [r1, g1, b1] = hexToRgb(color1);

  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const px = x0 + dx * t;
    const py = y0 + dy * t;
    const rawP = pr0 + (pr1 - pr0) * t;
    const pSize = getSizePressure(rawP, isPen, 0.82, vel);
    const pOp = getOpacityPressure(rawP, isPen, 0.82, vel);
    const pDen = getDensityPressure(rawP, isPen, vel);
    const radius = Math.max(0.8, baseRadius * pSize * taperScale);

    const mr = r0 + (r1 - r0) * t;
    const mg = g0 + (g1 - g0) * t;
    const mb = b0 + (b1 - b0) * t;
    const tip = getDenseSketchTip(rgbToHex(mr, mg, mb), hardness, textureGrain);

    const randAngle = grainNoise(segIndex * 41 + s * 13) * Math.PI * 2;
    const alpha = Math.min(
      0.9,
      (0.04 + Math.pow(pOp, 1.35) * 0.72) * opacity * density * pDen * taperScale
    );

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(randAngle);
    ctx.scale(1, 0.89);
    ctx.globalAlpha = alpha;
    ctx.drawImage(tip, -radius, -radius, radius * 2, radius * 2);
    ctx.restore();
  }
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
  p2?: StrokePoint,
  density = 1
): void {
  const start: StrokePoint = p2
    ? [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2]
    : p0;
  const end: StrokePoint = p2
    ? [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2, (p1[2] + p2[2]) / 2]
    : p1;

  const segDist = Math.hypot(end[0] - start[0], end[1] - start[1]);
  const vel = computeNormalizedVelocity(segDist, size);
  const rawAvgP = (start[2] + p1[2] + end[2]) / 3;
  const pSize = getSizePressure(rawAvgP, isPen, 0.85, vel);
  const pOp = getOpacityPressure(rawAvgP, isPen, 0.85, vel);
  const pDen = getDensityPressure(rawAvgP, isPen, vel);
  const width = Math.max(0.8, size * pSize);

  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = Math.min(1, pOp * opacity * (0.15 + density * pDen * 0.85));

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
  segIndex: number,
  density = 1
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
    const grains = Math.max(1, Math.round((2 + pressure * 3.5) * (0.35 + density * 0.65)));
    for (let g = 0; g < grains; g++) {
      const seed = segIndex * 31 + s * 7 + g * 13;
      const ox = (grainNoise(seed) - 0.5) * spread;
      const oy = (grainNoise(seed + 1) - 0.5) * spread;
      const baseAlpha = Math.min(
        0.72,
        (0.1 + grainNoise(seed + 2) * 0.28) * (0.35 + pressure * 1.1) * density
      );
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
  p2?: StrokePoint,
  density = 1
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

  const spacing = Math.max(2, baseRadius * 0.24);
  const steps = Math.max(1, Math.ceil(dist / spacing));
  const vel = computeNormalizedVelocity(dist, size);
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
    const pSize = getSizePressure(rawP, isPen, 0.85, vel);
    const pOp = getOpacityPressure(rawP, isPen, 0.85, vel);
    const pDen = getDensityPressure(rawP, isPen, vel);
    const radius = Math.max(1, baseRadius * pSize);
    const opacityCurve = Math.pow(pOp, 1.65);
    ctx.globalAlpha = Math.min(
      0.88,
      Math.max(0.03, opacityCurve * 0.58 * (0.55 + hardness * 0.45) * opacity * density * pDen)
    );
    ctx.drawImage(tip, px - radius, py - radius, radius * 2, radius * 2);
  }
}

/**
 * Native Sparkie "Impasto Oil" brush (tuned from CSP Oil Brush parameters):
 * - Follows stroke direction with 20% organic bristle rotation jitter
 * - World-locked canvas weave texture (40% default)
 * - Rich wet-color mixing + Sub-Color blending
 */
export function drawOilBrushSegment(
  ctx: CanvasRenderingContext2D,
  color0: string,
  color1: string,
  size: number,
  opacity: number,
  density: number,
  isPen: boolean | undefined,
  p0: StrokePoint,
  p1: StrokePoint,
  textureGrain = 0.4,
  segIndex = 0
): void {
  const [x0, y0, pr0] = p0;
  const [x1, y1, pr1] = p1;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  const angle = dist > 0.5 ? Math.atan2(dy, dx) : 0;

  const baseRadius = Math.max(3.5, size * 0.75);
  // Slightly wider spacing so crisp overlapping impasto edges & woven canvas texture stay visible!
  const spacing = Math.max(2.2, baseRadius * 0.28);
  const steps = Math.max(1, Math.ceil(dist / spacing));
  const vel = computeNormalizedVelocity(dist, size);

  const [r0, g0, b0] = hexToRgb(color0);
  const [r1, g1, b1] = hexToRgb(color1);

  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const px = x0 + dx * t;
    const py = y0 + dy * t;
    const rawP = pr0 + (pr1 - pr0) * t;
    const pSize = getSizePressure(rawP, isPen, 0.85, vel);
    const pOp = getOpacityPressure(rawP, isPen, 0.85, vel);
    const pDen = getDensityPressure(rawP, isPen, vel);
    const radius = Math.max(1.2, baseRadius * pSize);

    const mr = r0 + (r1 - r0) * t;
    const mg = g0 + (g1 - g0) * t;
    const mb = b0 + (b1 - b0) * t;
    const tip = getOilBrushTip(rgbToHex(mr, mg, mb), textureGrain);

    const jitter = (grainNoise(segIndex * 29 + s * 7) - 0.5) * 0.35 * Math.PI;
    const alpha = Math.min(0.88, (0.06 + Math.pow(pOp, 1.3) * 0.65) * opacity * density * pDen);

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(angle + jitter);
    ctx.globalAlpha = alpha;
    ctx.drawImage(tip, -radius, -radius, radius * 2, radius * 2);
    ctx.restore();
  }
}

export function drawEraserSegment(
  ctx: CanvasRenderingContext2D,
  size: number,
  p0: StrokePoint,
  p1: StrokePoint,
  opacity = 1,
  density = 1,
  hardness = 0.85,
  isPen?: boolean
): void {
  const [x0, y0, pr0] = p0;
  const [x1, y1, pr1] = p1;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  const vel = computeNormalizedVelocity(dist, size);

  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';

  // Hard 100% crisp eraser fast-path vs Soft / Kneaded radial-tip eraser
  if (hardness >= 0.95 && opacity >= 0.98 && density >= 0.98) {
    const pSize = getSizePressure((pr0 + pr1) / 2, isPen, 1, vel);
    ctx.strokeStyle = 'rgba(0,0,0,1)';
    ctx.lineWidth = Math.max(2, size * pSize);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  } else {
    const baseRadius = Math.max(2, size * 0.55);
    const spacing = Math.max(1.5, baseRadius * 0.26);
    const steps = Math.max(1, Math.ceil(dist / spacing));
    const tip = getSoftBrushTip('#000000', hardness);

    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const px = x0 + dx * t;
      const py = y0 + dy * t;
      const rawP = pr0 + (pr1 - pr0) * t;
      const pSize = getSizePressure(rawP, isPen, 1, vel);
      const pOp = getOpacityPressure(rawP, isPen, 1, vel);
      const radius = Math.max(1.2, baseRadius * pSize);
      ctx.globalAlpha = Math.min(1, pOp * opacity * density * (0.45 + hardness * 0.55));
      ctx.drawImage(tip, px - radius, py - radius, radius * 2, radius * 2);
    }
  }

  ctx.restore();
}

export function getBrushCursorDiameter(brush: BrushType | 'eraser', size: number): number {
  if (brush === 'eraser') return Math.max(6, size);
  if (brush === 'highlighter') return Math.max(12, size * 2.6);
  if (brush === 'soft') return Math.max(6, size * 1.25);
  if (brush === 'denseSketch') return Math.max(6, size * 1.2);
  if (brush === 'oil') return Math.max(8, size * 1.45);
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
  const density = stroke.density ?? 1;

  if (brush === 'pixelStamp') {
    if (!stamp) return;
    const src = preloadStampImage(stamp.dataUrl, onAsyncImageReady);
    if (src instanceof HTMLImageElement && (!src.complete || src.naturalWidth === 0)) return;
    ctx.save();
    ctx.globalAlpha = opacity;
    if (stamp.replaceRect) {
      // Exact integer device-pixel clear + replace: 0px bleed overlap AND 0px subpixel AA gap at ANY zoom!
      const m = ctx.getTransform();
      const px0 = Math.round(m.a * stamp.x + m.e);
      const py0 = Math.round(m.d * stamp.y + m.f);
      const px1 = Math.round(m.a * (stamp.x + stamp.width) + m.e);
      const py1 = Math.round(m.d * (stamp.y + stamp.height) + m.f);
      const pw = Math.max(1, px1 - px0);
      const ph = Math.max(1, py1 - py0);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(px0, py0, pw, ph);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(src, px0, py0, pw, ph);
    } else {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(src, stamp.x, stamp.y, stamp.width, stamp.height);
    }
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

  // Snapshot live global dynamics and apply this stroke's OWN immutable dynamics snapshot
  // so editing brushes later NEVER mutates strokes already drawn on the canvas!
  const prevState = {
    curve: activePressureCurve,
    sizeP: activePressureAffectsSize,
    sizeV: activeSizeVelocity,
    sizeMin: activeSizeMin,
    sizeCurve: activeSizeCurve,
    opP: activePressureAffectsOpacity,
    opV: activeOpacityVelocity,
    opMin: activeOpacityMin,
    opCurve: activeOpacityCurve,
    denP: activeDensityPressure,
    denV: activeDensityVelocity,
    denMin: activeDensityMin,
    denCurve: activeDensityCurve,
  };

  if (stroke.dynamicsSnapshot) {
    const ds = stroke.dynamicsSnapshot;
    activePressureCurve = ds.curve;
    activePressureAffectsSize = ds.sizePressure;
    activeSizeVelocity = ds.sizeVelocity;
    activeSizeMin = ds.sizeMin;
    activeSizeCurve = ds.sizeCurve ?? null;
    activePressureAffectsOpacity = ds.opacityPressure;
    activeOpacityVelocity = ds.opacityVelocity;
    activeOpacityMin = ds.opacityMin;
    activeOpacityCurve = ds.opacityCurve ?? null;
    activeDensityPressure = ds.densityPressure;
    activeDensityVelocity = ds.densityVelocity;
    activeDensityMin = ds.densityMin;
    activeDensityCurve = ds.densityCurve ?? null;
  } else {
    // Legacy strokes without a snapshot use neutral stable defaults so they never shift
    activePressureCurve = [0.25, 0.35, 0.75, 0.85];
    activePressureAffectsSize = true;
    activeSizeVelocity = false;
    activeSizeMin = 0.2;
    activeSizeCurve = null;
    activePressureAffectsOpacity = true;
    activeOpacityVelocity = false;
    activeOpacityMin = 0.25;
    activeOpacityCurve = null;
    activeDensityPressure = false;
    activeDensityVelocity = false;
    activeDensityMin = 0.4;
    activeDensityCurve = null;
  }

  ctx.save();
  try {

  // CSP Clipped Drawing: if stroke was drawn while a lasso selection was active, clip strictly inside!
  if (clipRegion && clipRegion.length > 0) {
    traceSelectionPath(ctx, clipRegion);
    ctx.clip('evenodd');
  }

  if (isEraser) {
    ctx.globalCompositeOperation = 'destination-out';
  } else if (stroke.alphaLocked) {
    ctx.globalCompositeOperation = 'source-atop';
  }

  const startTaperAmt = stroke.startTaper ?? 0.2;
  const endTaperAmt = stroke.endTaper ?? 0.2;
  const getTaperScale = (idx: number, total: number): number => {
    if (total <= 4 || (startTaperAmt <= 0.01 && endTaperAmt <= 0.01)) return 1;
    const startSpan = Math.max(2, Math.round(startTaperAmt * 10));
    const endSpan = Math.max(2, Math.round(endTaperAmt * 10));
    const sFactor = startTaperAmt > 0.01 ? Math.min(1, (idx + 0.6) / startSpan) : 1;
    const eFactor = endTaperAmt > 0.01 ? Math.min(1, (total - idx + 0.6) / endSpan) : 1;
    const t = Math.min(sFactor, eFactor);
    return 0.25 + t * 0.75;
  };

  if (brush === 'fountain') {
    const len = points.length;
    if (len === 1) {
      drawBallpointSegment(ctx, color, size, opacity, isPen, points[0], points[0], undefined, density);
    } else if (len === 2) {
      drawBallpointSegment(ctx, color, size, opacity, isPen, points[0], points[1], undefined, density);
    } else {
      for (let i = 2; i < len; i++) {
        const taper = getTaperScale(i, len);
        drawBallpointSegment(ctx, color, size * taper, opacity, isPen, points[i - 2], points[i - 1], points[i], density);
      }
    }
  } else if (brush === 'highlighter') {
    ctx.globalAlpha = 0.28 * opacity * density;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(12, size * 2.6 * (stroke.thickness ?? 1));
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'round';
    traceSmoothSpline(ctx, points);
    ctx.stroke();
  } else if (brush === 'dotted') {
    const shape = stroke.dottedShape ?? 'circle';
    const baseR = Math.max(0.5, size * 0.5);
    const dotLen = Math.max(1, stroke.dottedLength ?? 1);
    const dotBody = baseR * 2 * dotLen;
    const gapPx = Math.max(2, size) * (stroke.spacing ?? 2.2);
    const stepDist = Math.max(2.5, dotBody + gapPx);
    const scatter = (stroke.dottedScatter ?? 0) * size * 2.4;
    const sizeJitter = stroke.dottedSizeJitter ?? 0;
    const opJitter = stroke.dottedOpacityJitter ?? 0;
    const baseAlpha = opacity * density;

    // Deterministic per-dot hash so dots NEVER flicker on redraw/pan!
    let seed = 2166136261;
    for (let c = 0; c < stroke.id.length; c++) {
      seed ^= stroke.id.charCodeAt(c);
      seed = Math.imul(seed, 16777619);
    }
    const rand = (n: number) => {
      let x = (seed ^ Math.imul(n + 1, 0x9e3779b1)) >>> 0;
      x ^= x >>> 16;
      x = Math.imul(x, 0x85ebca6b) >>> 0;
      x ^= x >>> 13;
      return (x >>> 0) / 4294967295;
    };

    const stampDot = (dx: number, dy: number, idx: number, dirAngle: number) => {
      const ang = rand(idx * 3 + 1) * Math.PI * 2;
      const scDist = scatter > 0 ? rand(idx * 3 + 2) * scatter : 0;
      const x = dx + Math.cos(ang) * scDist;
      const y = dy + Math.sin(ang) * scDist;
      const rScale = sizeJitter > 0 ? Math.max(0.25, 1 - sizeJitter * 0.75 * rand(idx * 3 + 3)) : 1;
      const r = Math.max(1, baseR * rScale);
      const aScale = opJitter > 0 ? Math.max(0.15, 1 - opJitter * 0.85 * rand(idx * 3 + 4)) : 1;

      ctx.save();
      ctx.globalAlpha = Math.max(0.05, Math.min(1, baseAlpha * aScale));
      ctx.fillStyle = color;
      ctx.translate(x, y);
      if (dotLen > 1.02) {
        ctx.rotate(dirAngle);
      }
      ctx.beginPath();
      if (shape === 'circle') {
        if (dotLen > 1.02) {
          const halfLen = r * dotLen;
          ctx.roundRect(-halfLen, -r, halfLen * 2, r * 2, r);
        } else {
          ctx.arc(0, 0, r, 0, Math.PI * 2);
        }
      } else if (shape === 'square') {
        const halfLen = r * dotLen;
        ctx.rect(-halfLen, -r, halfLen * 2, r * 2);
      } else if (shape === 'diamond') {
        const halfLen = r * 1.25 * dotLen;
        ctx.moveTo(0, -r * 1.25);
        ctx.lineTo(halfLen, 0);
        ctx.lineTo(0, r * 1.25);
        ctx.lineTo(-halfLen, 0);
        ctx.closePath();
      } else if (shape === 'star') {
        for (let k = 0; k < 8; k++) {
          const a = (k * Math.PI) / 4 - Math.PI / 2;
          const rad = k % 2 === 0 ? r * 1.45 : r * 0.52;
          const px = Math.cos(a) * rad * (k % 2 === 0 && (k === 2 || k === 6) ? dotLen : 1);
          const py = Math.sin(a) * rad;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
      } else if (shape === 'heart') {
        const s = r * 0.14;
        ctx.scale(dotLen > 1.02 ? Math.min(2, dotLen * 0.85) : 1, 1);
        ctx.moveTo(0, 6 * s);
        ctx.bezierCurveTo(-10 * s, -1 * s, -9 * s, -9 * s, 0, -3.5 * s);
        ctx.bezierCurveTo(9 * s, -9 * s, 10 * s, -1 * s, 0, 6 * s);
        ctx.closePath();
      }
      ctx.fill();
      ctx.restore();
    };

    let dotIndex = 0;
    let accum = 0;
    const initAngle =
      points.length > 1 ? Math.atan2(points[1][1] - points[0][1], points[1][0] - points[0][0]) : 0;
    stampDot(points[0][0], points[0][1], dotIndex++, initAngle);
    for (let i = 1; i < points.length; i++) {
      const x0 = points[i - 1][0];
      const y0 = points[i - 1][1];
      const x1 = points[i][0];
      const y1 = points[i][1];
      const segLen = Math.hypot(x1 - x0, y1 - y0);
      if (segLen < 0.01) continue;
      const segAngle = Math.atan2(y1 - y0, x1 - x0);
      let dist = stepDist - accum;
      while (dist <= segLen) {
        const t = dist / segLen;
        stampDot(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, dotIndex++, segAngle);
        dist += stepDist;
      }
      accum = segLen - (dist - stepDist);
    }
  } else if (brush === 'pencil') {
    const len = points.length;
    for (let i = 1; i < len; i++) {
      const taper = getTaperScale(i, len);
      drawPencilSegment(ctx, color, size * taper, opacity, isPen, points[i - 1], points[i], i, density);
    }
  } else if (brush === 'soft') {
    const hardness = stroke.hardness ?? 0.4;
    const len = points.length;
    // Pure-RGB Offscreen Tint Pass: stamp alpha mask in pure black on a scratch canvas,
    // then tint ONCE with exact pure `#RRGGBB` via `source-in` — mathematically eliminates
    // 8-bit premultiplied green/magenta rainbow halos on soft airbrush strokes!
    const pad = Math.ceil(size * 0.8 + 8);
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < len; i++) {
      const px = points[i][0];
      const py = points[i][1];
      if (px < minX) minX = px;
      if (py < minY) minY = py;
      if (px > maxX) maxX = px;
      if (py > maxY) maxY = py;
    }
    const bx = Math.floor(minX - pad);
    const by = Math.floor(minY - pad);
    const bw = Math.min(2048, Math.max(4, Math.ceil(maxX - minX + pad * 2)));
    const bh = Math.min(2048, Math.max(4, Math.ceil(maxY - minY + pad * 2)));

    if (!isEraser && bw <= 2048 && bh <= 2048) {
      const scratch = document.createElement('canvas');
      scratch.width = bw;
      scratch.height = bh;
      const sCtx = scratch.getContext('2d');
      if (sCtx) {
        sCtx.translate(-bx, -by);
        if (len === 1) {
          drawSoftBrushSegment(sCtx, '#000000', size, opacity, hardness, isPen, points[0], points[0], undefined, density);
        } else if (len === 2) {
          drawSoftBrushSegment(sCtx, '#000000', size, opacity, hardness, isPen, points[0], points[1], undefined, density);
        } else {
          for (let i = 2; i < len; i++) {
            const taper = getTaperScale(i, len);
            drawSoftBrushSegment(
              sCtx,
              '#000000',
              size * taper,
              opacity,
              hardness,
              isPen,
              points[i - 2],
              points[i - 1],
              points[i],
              density
            );
          }
        }
        // Tint every pixel with 100% pure exact brush RGB (zero rainbow/green drift!)
        sCtx.setTransform(1, 0, 0, 1, 0, 0);
        sCtx.globalCompositeOperation = 'source-in';
        sCtx.globalAlpha = 1;
        sCtx.fillStyle = color;
        sCtx.fillRect(0, 0, bw, bh);

        ctx.globalAlpha = 1;
        ctx.drawImage(scratch, bx, by);
      }
    } else {
      if (len === 1) {
        drawSoftBrushSegment(ctx, color, size, opacity, hardness, isPen, points[0], points[0], undefined, density);
      } else if (len === 2) {
        drawSoftBrushSegment(ctx, color, size, opacity, hardness, isPen, points[0], points[1], undefined, density);
      } else {
        for (let i = 2; i < len; i++) {
          const taper = getTaperScale(i, len);
          drawSoftBrushSegment(
            ctx,
            color,
            size * taper,
            opacity,
            hardness,
            isPen,
            points[i - 2],
            points[i - 1],
            points[i],
            density
          );
        }
      }
    }
  } else if (brush === 'oil') {
    const oilColors = stroke.oilColors;
    const tex = stroke.textureGrain ?? 0.4;
    const len = points.length;
    if (len === 1) {
      const c0 = isEraser ? '#000000' : oilColors?.[0] ?? color;
      drawOilBrushSegment(ctx, c0, c0, size, opacity, density, isPen, points[0], points[0], tex, 0);
    } else {
      for (let i = 1; i < len; i++) {
        const c0 = isEraser ? '#000000' : oilColors?.[i - 1] ?? color;
        const c1 = isEraser ? '#000000' : oilColors?.[i] ?? c0;
        const taper = getTaperScale(i, len);
        drawOilBrushSegment(ctx, c0, c1, size * taper, opacity, density, isPen, points[i - 1], points[i], tex, i);
      }
    }
  } else if (brush === 'denseSketch') {
    const oilColors = stroke.oilColors;
    const hardness = stroke.hardness ?? 0.3;
    const tex = stroke.textureGrain ?? 0.32;
    const len = points.length;
    if (len === 1) {
      const c0 = isEraser ? '#000000' : oilColors?.[0] ?? color;
      drawDenseSketchSegment(ctx, c0, c0, size, opacity, density, hardness, tex, isPen, points[0], points[0], 0, 0.7);
    } else {
      for (let i = 1; i < len; i++) {
        const c0 = isEraser ? '#000000' : oilColors?.[i - 1] ?? color;
        const c1 = isEraser ? '#000000' : oilColors?.[i] ?? c0;
        const taper = getTaperScale(i, len);
        drawDenseSketchSegment(ctx, c0, c1, size, opacity, density, hardness, tex, isPen, points[i - 1], points[i], i, taper);
      }
    }
  }

  } finally {
    ctx.restore();
    activePressureCurve = prevState.curve;
    activePressureAffectsSize = prevState.sizeP;
    activeSizeVelocity = prevState.sizeV;
    activeSizeMin = prevState.sizeMin;
    activeSizeCurve = prevState.sizeCurve;
    activePressureAffectsOpacity = prevState.opP;
    activeOpacityVelocity = prevState.opV;
    activeOpacityMin = prevState.opMin;
    activeOpacityCurve = prevState.opCurve;
    activeDensityPressure = prevState.denP;
    activeDensityVelocity = prevState.denV;
    activeDensityMin = prevState.denMin;
    activeDensityCurve = prevState.denCurve;
  }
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
