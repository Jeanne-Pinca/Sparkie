/**
 * Fast Scanline Flood Fill (CSP-style Paint Bucket):
 * - Supports Tolerance (0..100)
 * - Supports CSP Area Scaling (1px expand so flat colors tuck cleanly under anti-aliased lineart with zero white halo!)
 * - Supports Refer Other Layers (pass either active layer ImageData OR composite ImageData!)
 */

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
      : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [229, 115, 153];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export interface FloodFillResult {
  canvas: HTMLCanvasElement;
  minX: number;
  minY: number;
  width: number;
  height: number;
}

export function runFloodFill(
  refData: ImageData,
  startX: number,
  startY: number,
  fillHex: string,
  tolerance = 32,
  opacity = 1,
  expandPx = 1
): FloodFillResult | null {
  const { width, height, data } = refData;
  const sx = Math.round(startX);
  const sy = Math.round(startY);
  if (sx < 0 || sy < 0 || sx >= width || sy >= height) return null;

  const startIdx = (sy * width + sx) * 4;
  const tR = data[startIdx];
  const tG = data[startIdx + 1];
  const tB = data[startIdx + 2];
  const tA = data[startIdx + 3];

  const [fR, fG, fB] = hexToRgb(fillHex);
  const fA = Math.round(Math.max(0.05, Math.min(1, opacity)) * 255);

  // If clicking on an area already filled with the exact same color, skip
  if (
    tA > 240 &&
    Math.abs(tR - fR) < 4 &&
    Math.abs(tG - fG) < 4 &&
    Math.abs(tB - fB) < 4 &&
    Math.abs(tA - fA) < 4
  ) {
    return null;
  }

  // Tolerance scaled to RGBA Manhattan/max-channel distance
  const tol = Math.max(2, Math.round((tolerance / 100) * 180));
  const visited = new Uint8Array(width * height);
  const filled = new Uint8Array(width * height);

  const matches = (idx4: number): boolean => {
    const a = data[idx4 + 3];
    if (tA < 16) {
      // Starting on transparent background: stop at any opaque or semi-opaque lineart
      return a <= Math.max(24, tol);
    }
    return (
      Math.abs(data[idx4] - tR) <= tol &&
      Math.abs(data[idx4 + 1] - tG) <= tol &&
      Math.abs(data[idx4 + 2] - tB) <= tol &&
      Math.abs(a - tA) <= tol
    );
  };

  let minX = sx;
  let maxX = sx;
  let minY = sy;
  let maxY = sy;

  // Iterative scanline stack (fast & immune to call-stack overflow)
  const stack: number[] = [sx, sy];
  while (stack.length > 0) {
    const y = stack.pop()!;
    let x = stack.pop()!;
    const rowOff = y * width;

    while (x >= 0 && !visited[rowOff + x] && matches((rowOff + x) * 4)) {
      x--;
    }
    x++;

    let spanAbove = false;
    let spanBelow = false;

    while (x < width && !visited[rowOff + x] && matches((rowOff + x) * 4)) {
      const pos = rowOff + x;
      visited[pos] = 1;
      filled[pos] = 1;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      if (y > 0) {
        const upPos = pos - width;
        const upMatch = !visited[upPos] && matches(upPos * 4);
        if (!spanAbove && upMatch) {
          stack.push(x, y - 1);
          spanAbove = true;
        } else if (spanAbove && !upMatch) {
          spanAbove = false;
        }
      }
      if (y < height - 1) {
        const dnPos = pos + width;
        const dnMatch = !visited[dnPos] && matches(dnPos * 4);
        if (!spanBelow && dnMatch) {
          stack.push(x, y + 1);
          spanBelow = true;
        } else if (spanBelow && !dnMatch) {
          spanBelow = false;
        }
      }
      x++;
    }
  }

  // Optional 1px CSP Area Scaling dilation to close anti-aliased lineart halos
  const pad = Math.max(0, Math.min(2, Math.round(expandPx)));
  const outMinX = Math.max(0, minX - pad);
  const outMinY = Math.max(0, minY - pad);
  const outMaxX = Math.min(width - 1, maxX + pad);
  const outMaxY = Math.min(height - 1, maxY + pad);
  const outW = outMaxX - outMinX + 1;
  const outH = outMaxY - outMinY + 1;
  if (outW <= 0 || outH <= 0) return null;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) return null;
  const outImg = outCtx.createImageData(outW, outH);
  const out = outImg.data;

  for (let y = outMinY; y <= outMaxY; y++) {
    const oy = (y - outMinY) * outW;
    const rowOff = y * width;
    for (let x = outMinX; x <= outMaxX; x++) {
      let isFilled = filled[rowOff + x] === 1;
      if (!isFilled && pad > 0) {
        // 4-neighbor dilation for crisp 1px tuck under anti-aliased ink
        if (
          (x > 0 && filled[rowOff + x - 1] === 1) ||
          (x < width - 1 && filled[rowOff + x + 1] === 1) ||
          (y > 0 && filled[rowOff - width + x] === 1) ||
          (y < height - 1 && filled[rowOff + width + x] === 1)
        ) {
          isFilled = true;
        }
      }
      if (isFilled) {
        const idx = (oy + (x - outMinX)) * 4;
        out[idx] = fR;
        out[idx + 1] = fG;
        out[idx + 2] = fB;
        out[idx + 3] = fA;
      }
    }
  }

  outCtx.putImageData(outImg, 0, 0);
  return {
    canvas: outCanvas,
    minX: outMinX,
    minY: outMinY,
    width: outW,
    height: outH,
  };
}
