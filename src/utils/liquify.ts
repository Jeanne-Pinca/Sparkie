import type { LiquifyMode } from '../types/canvas';

export interface LiquifySession {
  width: number;
  height: number;
  /** Untouched original sharp pixels from pointerdown (sampled ONCE -> ZERO cumulative blur!) */
  origPixels: Uint8ClampedArray;
  /** Working output ImageData blitted to screen */
  outImgData: ImageData;
  /** Downsampled displacement field (1/4 res) storing cumulative (dx, dy) offset into origPixels */
  gridW: number;
  gridH: number;
  gridScale: number;
  dispX: Float32Array;
  dispY: Float32Array;
}

export function createLiquifySession(srcImgData: ImageData): LiquifySession {
  const { width, height } = srcImgData;
  const origPixels = new Uint8ClampedArray(srcImgData.data);
  const outImgData = new ImageData(new Uint8ClampedArray(srcImgData.data), width, height);
  // CSP-style fine 2px displacement field for velvety-smooth, non-blocky lineart warping
  const gridScale = 2;
  const gridW = Math.max(2, Math.ceil(width / gridScale) + 1);
  const gridH = Math.max(2, Math.ceil(height / gridScale) + 1);
  return {
    width,
    height,
    origPixels,
    outImgData,
    gridW,
    gridH,
    gridScale,
    dispX: new Float32Array(gridW * gridH),
    dispY: new Float32Array(gridW * gridH),
  };
}

/**
 * Zero-Blur Displacement-Field Liquify Step:
 * 1) Advects the lightweight 1/4-res displacement field inside the brush circle
 * 2) Renders the affected pixels ONCE directly from `origPixels` (zero repeated-resampling blur!)
 */
export function stepLiquifySession(
  session: LiquifySession,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
  radius: number,
  strength: number,
  mode: LiquifyMode,
  opacity = 1
): { minX: number; minY: number; maxX: number; maxY: number } | null {
  const { width, height, origPixels, outImgData, gridW, gridH, gridScale, dispX, dispY } = session;
  const r = Math.max(6, radius);
  const rSq = r * r;
  const invRSq = 1 / rSq;

  const minX = Math.max(0, Math.floor(cx - r));
  const maxX = Math.min(width - 1, Math.ceil(cx + r));
  const minY = Math.max(0, Math.floor(cy - r));
  const maxY = Math.min(height - 1, Math.ceil(cy + r));
  if (minX >= maxX || minY >= maxY) return null;

  // 1) Update displacement field on the lightweight 1/4-res grid
  const gMinX = Math.max(0, Math.floor(minX / gridScale));
  const gMaxX = Math.min(gridW - 1, Math.ceil(maxX / gridScale));
  const gMinY = Math.max(0, Math.floor(minY / gridScale));
  const gMaxY = Math.min(gridH - 1, Math.ceil(maxY / gridScale));

  // CSP-style responsive clay-like strength curve & smooth cosine bell falloff
  const pushScale = Math.min(1.0, 0.25 + strength * 0.75);
  const radialScale = 0.06 + strength * 0.24;
  const isPush = mode === 'push';
  const isExpand = mode === 'expand';

  // Snapshot the local grid patch so advection reads consistent neighbors
  const pgW = gMaxX - gMinX + 1;
  const pgH = gMaxY - gMinY + 1;
  const snapX = new Float32Array(pgW * pgH);
  const snapY = new Float32Array(pgW * pgH);
  for (let gy = gMinY; gy <= gMaxY; gy++) {
    const srcOff = gy * gridW + gMinX;
    const dstOff = (gy - gMinY) * pgW;
    snapX.set(dispX.subarray(srcOff, srcOff + pgW), dstOff);
    snapY.set(dispY.subarray(srcOff, srcOff + pgW), dstOff);
  }

  for (let gy = gMinY; gy <= gMaxY; gy++) {
    const py = gy * gridScale;
    const oy = py - cy;
    const oySq = oy * oy;
    for (let gx = gMinX; gx <= gMaxX; gx++) {
      const px = gx * gridScale;
      const ox = px - cx;
      const distSq = ox * ox + oySq;
      if (distSq >= rSq) continue;

      // CSP velvety bell-curve falloff (smooth zero derivative at center AND outer rim)
      const norm = 1 - distSq * invRSq;
      const falloff = norm * norm * (3 - 2 * norm) * norm;

      let stepOx = 0;
      let stepOy = 0;
      if (isPush) {
        stepOx = -dx * falloff * pushScale;
        stepOy = -dy * falloff * pushScale;
      } else if (isExpand) {
        stepOx = -ox * falloff * radialScale;
        stepOy = -oy * falloff * radialScale;
      } else {
        stepOx = ox * falloff * radialScale;
        stepOy = oy * falloff * radialScale;
      }

      // Advect existing displacement from the source grid coordinate so pushes accumulate smoothly!
      const sgx = (px + stepOx) / gridScale;
      const sgy = (py + stepOy) / gridScale;
      const gx0 = Math.max(0, Math.min(gridW - 2, sgx | 0));
      const gy0 = Math.max(0, Math.min(gridH - 2, sgy | 0));
      const fx = Math.max(0, Math.min(1, sgx - gx0));
      const fy = Math.max(0, Math.min(1, sgy - gy0));

      const readG = (arr: Float32Array, snap: Float32Array, x: number, y: number) => {
        if (x >= gMinX && x <= gMaxX && y >= gMinY && y <= gMaxY) {
          return snap[(y - gMinY) * pgW + (x - gMinX)];
        }
        return arr[y * gridW + x];
      };

      const prevDx =
        (readG(dispX, snapX, gx0, gy0) * (1 - fx) + readG(dispX, snapX, gx0 + 1, gy0) * fx) * (1 - fy) +
        (readG(dispX, snapX, gx0, gy0 + 1) * (1 - fx) + readG(dispX, snapX, gx0 + 1, gy0 + 1) * fx) * fy;
      const prevDy =
        (readG(dispY, snapY, gx0, gy0) * (1 - fx) + readG(dispY, snapY, gx0 + 1, gy0) * fx) * (1 - fy) +
        (readG(dispY, snapY, gx0, gy0 + 1) * (1 - fx) + readG(dispY, snapY, gx0 + 1, gy0 + 1) * fx) * fy;

      const idx = gy * gridW + gx;
      dispX[idx] = prevDx + stepOx;
      dispY[idx] = prevDy + stepOy;
    }
  }

  // 2) Render affected pixels ONCE directly from crisp `origPixels`!
  const out = outImgData.data;
  const maxW = width - 1;
  const maxH = height - 1;
  const invGrid = 1 / gridScale;
  const op = Math.min(1, Math.max(0.05, opacity));
  const invOp = 1 - op;
  const isFullOp = op >= 0.995;

  for (let y = minY; y <= maxY; y++) {
    const oy = y - cy;
    const oySq = oy * oy;
    const rowBase = y * width;

    const gyf = y * invGrid;
    const gy0 = gyf | 0;
    const gy1 = gy0 + 1 < gridH ? gy0 + 1 : gy0;
    const gfy = gyf - gy0;
    const igfy = 1 - gfy;
    const gRow0 = gy0 * gridW;
    const gRow1 = gy1 * gridW;

    for (let x = minX; x <= maxX; x++) {
      const ox = x - cx;
      if (ox * ox + oySq >= rSq) continue;

      const gxf = x * invGrid;
      const gx0 = gxf | 0;
      const gx1 = gx0 + 1 < gridW ? gx0 + 1 : gx0;
      const gfx = gxf - gx0;
      const igfx = 1 - gfx;

      const w00 = igfx * igfy;
      const w10 = gfx * igfy;
      const w01 = igfx * gfy;
      const w11 = gfx * gfy;

      const ddx =
        dispX[gRow0 + gx0] * w00 +
        dispX[gRow0 + gx1] * w10 +
        dispX[gRow1 + gx0] * w01 +
        dispX[gRow1 + gx1] * w11;
      const ddy =
        dispY[gRow0 + gx0] * w00 +
        dispY[gRow0 + gx1] * w10 +
        dispY[gRow1 + gx0] * w01 +
        dispY[gRow1 + gx1] * w11;

      const sx = x + ddx;
      const sy = y + ddy;
      const dstIdx = (rowBase + x) * 4;

      if (sx < 0 || sy < 0 || sx >= maxW || sy >= maxH) {
        out[dstIdx] = 0;
        out[dstIdx + 1] = 0;
        out[dstIdx + 2] = 0;
        out[dstIdx + 3] = 0;
        continue;
      }

      const x0 = sx | 0;
      const y0 = sy | 0;
      const fx = sx - x0;
      const fy = sy - y0;
      const ifx = 1 - fx;
      const ify = 1 - fy;

      const pw00 = ifx * ify;
      const pw10 = fx * ify;
      const pw01 = ifx * fy;
      const pw11 = fx * fy;

      const i00 = (y0 * width + x0) * 4;
      const i10 = i00 + 4;
      const i01 = i00 + width * 4;
      const i11 = i01 + 4;

      const a00 = origPixels[i00 + 3];
      const a10 = origPixels[i10 + 3];
      const a01 = origPixels[i01 + 3];
      const a11 = origPixels[i11 + 3];

      if ((a00 | a10 | a01 | a11 | origPixels[dstIdx + 3]) === 0) {
        out[dstIdx] = 0;
        out[dstIdx + 1] = 0;
        out[dstIdx + 2] = 0;
        out[dstIdx + 3] = 0;
        continue;
      }

      // CSP-grade premultiplied-alpha bilinear interpolation:
      // Prevents transparent (0,0,0,0) neighbors from darkening or muddying soft pink/pastel edges!
      const wa = a00 * pw00 + a10 * pw10 + a01 * pw01 + a11 * pw11;
      let wr = 0;
      let wg = 0;
      let wb = 0;
      if (wa > 0.001) {
        const aw00 = a00 * pw00;
        const aw10 = a10 * pw10;
        const aw01 = a01 * pw01;
        const aw11 = a11 * pw11;
        const invWa = 1 / wa;
        wr = (origPixels[i00] * aw00 + origPixels[i10] * aw10 + origPixels[i01] * aw01 + origPixels[i11] * aw11) * invWa;
        wg = (origPixels[i00 + 1] * aw00 + origPixels[i10 + 1] * aw10 + origPixels[i01 + 1] * aw01 + origPixels[i11 + 1] * aw11) * invWa;
        wb = (origPixels[i00 + 2] * aw00 + origPixels[i10 + 2] * aw10 + origPixels[i01 + 2] * aw01 + origPixels[i11 + 2] * aw11) * invWa;
      }

      if (isFullOp) {
        out[dstIdx] = wr;
        out[dstIdx + 1] = wg;
        out[dstIdx + 2] = wb;
        out[dstIdx + 3] = wa;
      } else {
        const origA = origPixels[dstIdx + 3];
        const outA = origA * invOp + wa * op;
        if (outA > 0.001) {
          const wOrig = origA * invOp;
          const wNew = wa * op;
          const invOutA = 1 / outA;
          out[dstIdx] = (origPixels[dstIdx] * wOrig + wr * wNew) * invOutA;
          out[dstIdx + 1] = (origPixels[dstIdx + 1] * wOrig + wg * wNew) * invOutA;
          out[dstIdx + 2] = (origPixels[dstIdx + 2] * wOrig + wb * wNew) * invOutA;
          out[dstIdx + 3] = outA;
        } else {
          out[dstIdx] = 0;
          out[dstIdx + 1] = 0;
          out[dstIdx + 2] = 0;
          out[dstIdx + 3] = 0;
        }
      }
    }
  }

  return { minX, minY, maxX, maxY };
}
