import React, { useEffect, useRef, useState } from 'react';
import { Pipette } from 'lucide-react';
import { useCanvasStore } from '../../store/useCanvasStore';
import { getColorName } from '../../utils/colorNames';

function hexToHsv(hex: string): { h: number; s: number; v: number } {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2) || '00', 16) / 255;
  const g = parseInt(clean.slice(2, 4) || '00', 16) / 255;
  const b = parseInt(clean.slice(4, 6) || '00', 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h = Math.round(h * 60);
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  return { h, s, v: max };
}

function hsvToHex(h: number, s: number, v: number): string {
  const hue = ((h % 360) + 360) % 360;
  const c = v * s;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = v - c;
  let r = 0,
    g = 0,
    b = 0;
  if (hue < 60) [r, g, b] = [c, x, 0];
  else if (hue < 120) [r, g, b] = [x, c, 0];
  else if (hue < 180) [r, g, b] = [0, c, x];
  else if (hue < 240) [r, g, b] = [0, x, c];
  else if (hue < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];

  const toHex = (n: number) =>
    Math.round((n + m) * 255)
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

const WHEEL_SIZE = 200;
const RING_THICKNESS = 20;
const INNER_SQUARE = 110;
const TRI_RADIUS = 74;

type ColorWheelMode = 'square' | 'triangle' | 'box' | 'sliders';

function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  const hue = ((h % 360) + 360) % 360;
  const c = v * s;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = v - c;
  let r = 0, g = 0, b = 0;
  if (hue < 60) [r, g, b] = [c, x, 0];
  else if (hue < 120) [r, g, b] = [x, c, 0];
  else if (hue < 180) [r, g, b] = [0, c, x];
  else if (hue < 240) [r, g, b] = [0, x, c];
  else if (hue < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}

function rgbToHex(r: number, g: number, b: number): string {
  const h = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0').toUpperCase();
  return `#${h(r)}${h(g)}${h(b)}`;
}

export const ColorStudioPanel: React.FC = () => {
  const brushColor = useCanvasStore((s) => s.brushColor);
  const primaryColor = useCanvasStore((s) => s.primaryColor);
  const secondaryColor = useCanvasStore((s) => s.secondaryColor);
  const activeColorSlot = useCanvasStore((s) => s.activeColorSlot);
  const isTransparentColor = useCanvasStore((s) => s.isTransparentColor);
  const presetColors = useCanvasStore((s) => s.presetColors);
  const tool = useCanvasStore((s) => s.tool);

  const setBrushColor = useCanvasStore((s) => s.setBrushColor);
  const setPresetColor = useCanvasStore((s) => s.setPresetColor);
  const selectColorSlot = useCanvasStore((s) => s.selectColorSlot);
  const swapColorSlots = useCanvasStore((s) => s.swapColorSlots);
  const toggleTransparentColor = useCanvasStore((s) => s.toggleTransparentColor);
  const setTool = useCanvasStore((s) => s.setTool);
  const startEyedropper = useCanvasStore((s) => s.startEyedropper);
  const showToast = useCanvasStore((s) => s.showToast);

  const [mode, setMode] = useState<ColorWheelMode>('square');
  const [hsv, setHsv] = useState(() => hexToHsv(brushColor));
  const [hexInput, setHexInput] = useState(brushColor.toUpperCase());

  const hsvRef = useRef(hsv);
  const lastEmittedRef = useRef(brushColor.toUpperCase());
  const wheelRef = useRef<HTMLDivElement>(null);
  const svRef = useRef<HTMLDivElement>(null);
  const triCanvasRef = useRef<HTMLCanvasElement>(null);
  const dragMode = useRef<'ring' | 'sv' | 'tri' | 'hueBar' | null>(null);

  useEffect(() => {
    const upper = brushColor.toUpperCase();
    if (upper === lastEmittedRef.current) return;
    lastEmittedRef.current = upper;
    const parsed = hexToHsv(upper);
    hsvRef.current = parsed;
    setHsv(parsed);
    setHexInput(upper);
  }, [brushColor]);

  const emitHsv = (next: { h: number; s: number; v: number }) => {
    hsvRef.current = next;
    setHsv(next);
    const hex = hsvToHex(next.h, next.s, next.v);
    lastEmittedRef.current = hex;
    setHexInput(hex);
    setBrushColor(hex);
  };

  const updateRingFromPoint = (clientX: number, clientY: number) => {
    const rect = wheelRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let angle = (Math.atan2(clientY - cy, clientX - cx) * 180) / Math.PI + 90;
    if (angle < 0) angle += 360;
    const h = Math.round(angle) % 360;
    const s = hsvRef.current.s < 0.02 ? 0.65 : hsvRef.current.s;
    const v = hsvRef.current.v < 0.02 ? 0.85 : hsvRef.current.v;
    emitHsv({ h, s, v });
  };

  const updateSvFromPoint = (clientX: number, clientY: number) => {
    const rect = svRef.current?.getBoundingClientRect();
    if (!rect) return;
    const s = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const v = 1 - Math.min(1, Math.max(0, (clientY - rect.top) / rect.height));
    emitHsv({ h: hsvRef.current.h, s, v });
  };

  // Equilateral SV Triangle vertices inside the inner wheel: Pure Hue (top), White (bottom-left), Black (bottom-right)
  const triSize = TRI_RADIUS * 2;
  const triCx = TRI_RADIUS;
  const triCy = TRI_RADIUS;
  const vHue: [number, number] = [triCx, triCy - TRI_RADIUS + 4];
  const vWhite: [number, number] = [
    triCx - (TRI_RADIUS - 4) * Math.cos(Math.PI / 6),
    triCy + (TRI_RADIUS - 4) * Math.sin(Math.PI / 6),
  ];
  const vBlack: [number, number] = [
    triCx + (TRI_RADIUS - 4) * Math.cos(Math.PI / 6),
    triCy + (TRI_RADIUS - 4) * Math.sin(Math.PI / 6),
  ];

  // Draw crisp pixel-perfect SV triangle whenever mode === 'triangle' or hue changes
  useEffect(() => {
    if (mode !== 'triangle') return;
    const canvas = triCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = triSize;
    const h = triSize;
    const img = ctx.createImageData(w, h);
    const data = img.data;
    const [hr, hg, hb] = hsvToRgb(hsv.h, 1, 1);

    const [x1, y1] = vHue;
    const [x2, y2] = vWhite;
    const [x3, y3] = vBlack;
    const denom = (y2 - y3) * (x1 - x3) + (x3 - x2) * (y1 - y3);

    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        const w1 = ((y2 - y3) * (px - x3) + (x3 - x2) * (py - y3)) / denom;
        const w2 = ((y3 - y1) * (px - x3) + (x1 - x3) * (py - y3)) / denom;
        const w3 = 1 - w1 - w2;
        if (w1 >= -0.015 && w2 >= -0.015 && w3 >= -0.015) {
          const cw1 = Math.max(0, w1);
          const cw2 = Math.max(0, w2);
          const cw3 = Math.max(0, w3);
          const sum = cw1 + cw2 + cw3 || 1;
          const b1 = cw1 / sum;
          const b2 = cw2 / sum;
          const idx = (py * w + px) * 4;
          data[idx] = Math.round(b1 * hr + b2 * 255);
          data[idx + 1] = Math.round(b1 * hg + b2 * 255);
          data[idx + 2] = Math.round(b1 * hb + b2 * 255);
          const edgeAlpha = Math.min(1, Math.min(w1, w2, w3) * 65 + 1);
          data[idx + 3] = Math.round(Math.max(0, Math.min(1, edgeAlpha)) * 255);
        }
      }
    }
    ctx.putImageData(img, 0, 0);
  }, [mode, hsv.h]);

  const updateTriFromPoint = (clientX: number, clientY: number) => {
    const rect = triCanvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const px = ((clientX - rect.left) / rect.width) * triSize;
    const py = ((clientY - rect.top) / rect.height) * triSize;
    const [x1, y1] = vHue;
    const [x2, y2] = vWhite;
    const [x3, y3] = vBlack;
    const denom = (y2 - y3) * (x1 - x3) + (x3 - x2) * (y1 - y3);
    let w1 = ((y2 - y3) * (px - x3) + (x3 - x2) * (py - y3)) / denom;
    let w2 = ((y3 - y1) * (px - x3) + (x1 - x3) * (py - y3)) / denom;
    let w3 = 1 - w1 - w2;
    w1 = Math.max(0, w1);
    w2 = Math.max(0, w2);
    w3 = Math.max(0, w3);
    const sum = w1 + w2 + w3 || 1;
    w1 /= sum;
    w2 /= sum;
    const v = Math.min(1, Math.max(0, w1 + w2));
    const s = v > 1e-4 ? Math.min(1, Math.max(0, w1 / v)) : 0;
    emitHsv({ h: hsvRef.current.h, s, v });
  };

  const triDotX =
    hsv.v * hsv.s * vHue[0] +
    hsv.v * (1 - hsv.s) * vWhite[0] +
    (1 - hsv.v) * vBlack[0];
  const triDotY =
    hsv.v * hsv.s * vHue[1] +
    hsv.v * (1 - hsv.s) * vWhite[1] +
    (1 - hsv.v) * vBlack[1];

  const [curR, curG, curB] = hsvToRgb(hsv.h, hsv.s, hsv.v);

  const handleHexCommit = (val: string) => {
    setHexInput(val);
    if (/^#[0-9A-Fa-f]{6}$/.test(val)) {
      const upper = val.toUpperCase();
      const parsed = hexToHsv(upper);
      hsvRef.current = parsed;
      setHsv(parsed);
      lastEmittedRef.current = upper;
      setBrushColor(upper);
    }
  };

  const ensureDrawingTool = () => {
    if (tool === 'select' || tool === 'hand' || tool === 'eraser') {
      setTool('fountain');
    }
  };

  const pureHueHex = hsvToHex(hsv.h, 1, 1);
  const currentHex = hsvToHex(hsv.h, hsv.s, hsv.v);
  const ringRadius = WHEEL_SIZE / 2 - RING_THICKNESS / 2;
  const rad = ((hsv.h - 90) * Math.PI) / 180;
  const handleX = WHEEL_SIZE / 2 + Math.cos(rad) * ringRadius;
  const handleY = WHEEL_SIZE / 2 + Math.sin(rad) * ringRadius;

  return (
    <div className="flex flex-col items-center gap-2.5 select-none">
      {/* Compact Color Picker Mode Switcher (Ring+Square • Ring+Triangle • Box • Sliders) */}
      <div
        className="w-full grid grid-cols-4 gap-0.5 p-0.5 rounded-xl border"
        style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
      >
        {(
          [
            { id: 'square', label: 'Square' },
            { id: 'triangle', label: 'Triangle' },
            { id: 'box', label: 'Box' },
            { id: 'sliders', label: 'Sliders' },
          ] as const
        ).map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setMode(m.id)}
            className="py-1 rounded-lg text-[9.5px] font-semibold transition-all"
            style={{
              background: mode === m.id ? 'var(--accent)' : 'transparent',
              color: mode === m.id ? '#FFFFFF' : 'var(--text-muted)',
            }}
          >
            {m.label}
          </button>
        ))}
      </div>

      {/* Mode 1 & 2: Bigger CSP Hue Ring + Square OR Procreate/Krita Hue Ring + Triangle */}
      {(mode === 'square' || mode === 'triangle') && (
        <div
          ref={wheelRef}
          onPointerDown={(e) => {
            e.stopPropagation();
            dragMode.current = 'ring';
            updateRingFromPoint(e.clientX, e.clientY);
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (dragMode.current === 'ring') {
              e.stopPropagation();
              updateRingFromPoint(e.clientX, e.clientY);
            }
          }}
          onPointerUp={() => {
            dragMode.current = null;
          }}
          onPointerCancel={() => {
            dragMode.current = null;
          }}
          className="relative rounded-full flex items-center justify-center cursor-pointer touch-none shrink-0"
          style={{
            width: WHEEL_SIZE,
            height: WHEEL_SIZE,
            background:
              'conic-gradient(#FF0000, #FFFF00, #00FF00, #00FFFF, #0000FF, #FF00FF, #FF0000)',
            boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.1)',
          }}
        >
          <div
            className="rounded-full flex items-center justify-center"
            style={{
              width: WHEEL_SIZE - RING_THICKNESS * 2,
              height: WHEEL_SIZE - RING_THICKNESS * 2,
              background: 'var(--bg-surface)',
            }}
          >
            {mode === 'square' ? (
              <div
                ref={svRef}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  dragMode.current = 'sv';
                  updateSvFromPoint(e.clientX, e.clientY);
                  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                }}
                onPointerMove={(e) => {
                  if (dragMode.current === 'sv') {
                    e.stopPropagation();
                    updateSvFromPoint(e.clientX, e.clientY);
                  }
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  dragMode.current = null;
                }}
                onPointerCancel={() => {
                  dragMode.current = null;
                }}
                className="relative rounded-md overflow-hidden cursor-crosshair touch-none border"
                style={{
                  width: INNER_SQUARE,
                  height: INNER_SQUARE,
                  borderColor: 'var(--border-subtle)',
                  background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, ${pureHueHex})`,
                }}
              >
                <div
                  className="absolute w-3.5 h-3.5 rounded-full border-2 border-white -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                  style={{
                    left: `${hsv.s * 100}%`,
                    top: `${(1 - hsv.v) * 100}%`,
                    background: currentHex,
                    boxShadow: '0 0 0 1.5px rgba(0,0,0,0.55)',
                  }}
                />
              </div>
            ) : (
              <div
                className="relative cursor-crosshair touch-none"
                style={{ width: triSize, height: triSize }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  dragMode.current = 'tri';
                  updateTriFromPoint(e.clientX, e.clientY);
                  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                }}
                onPointerMove={(e) => {
                  if (dragMode.current === 'tri') {
                    e.stopPropagation();
                    updateTriFromPoint(e.clientX, e.clientY);
                  }
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  dragMode.current = null;
                }}
                onPointerCancel={() => {
                  dragMode.current = null;
                }}
              >
                <canvas
                  ref={triCanvasRef}
                  width={triSize}
                  height={triSize}
                  className="w-full h-full block"
                />
                <div
                  className="absolute w-3.5 h-3.5 rounded-full border-2 border-white -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                  style={{
                    left: triDotX,
                    top: triDotY,
                    background: currentHex,
                    boxShadow: '0 0 0 1.5px rgba(0,0,0,0.55)',
                  }}
                />
              </div>
            )}
          </div>

          <div
            className="absolute w-4 h-4 rounded-full border-2 border-white -translate-x-1/2 -translate-y-1/2 pointer-events-none"
            style={{
              left: handleX,
              top: handleY,
              background: pureHueHex,
              boxShadow: '0 0 0 1.5px rgba(0,0,0,0.45)',
            }}
          />
        </div>
      )}

      {/* Mode 3: Figma / Photoshop Full SV Box + Horizontal Hue Bar */}
      {mode === 'box' && (
        <div className="w-full flex flex-col gap-2">
          <div
            ref={svRef}
            onPointerDown={(e) => {
              e.stopPropagation();
              dragMode.current = 'sv';
              updateSvFromPoint(e.clientX, e.clientY);
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (dragMode.current === 'sv') {
                e.stopPropagation();
                updateSvFromPoint(e.clientX, e.clientY);
              }
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              dragMode.current = null;
            }}
            onPointerCancel={() => {
              dragMode.current = null;
            }}
            className="relative w-full h-40 rounded-xl overflow-hidden cursor-crosshair touch-none border"
            style={{
              borderColor: 'var(--border-subtle)',
              background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, ${pureHueHex})`,
            }}
          >
            <div
              className="absolute w-3.5 h-3.5 rounded-full border-2 border-white -translate-x-1/2 -translate-y-1/2 pointer-events-none"
              style={{
                left: `${hsv.s * 100}%`,
                top: `${(1 - hsv.v) * 100}%`,
                background: currentHex,
                boxShadow: '0 0 0 1.5px rgba(0,0,0,0.55)',
              }}
            />
          </div>

          <input
            type="range"
            min={0}
            max={359}
            value={hsv.h}
            onChange={(e) => emitHsv({ ...hsvRef.current, h: Number(e.target.value) })}
            className="w-full h-3 rounded-full appearance-none cursor-pointer"
            style={{
              background:
                'linear-gradient(to right, #FF0000, #FFFF00, #00FF00, #00FFFF, #0000FF, #FF00FF, #FF0000)',
            }}
            title="Hue"
          />
        </div>
      )}

      {/* Mode 4: Precision HSV + RGB Sliders */}
      {mode === 'sliders' && (
        <div className="w-full flex flex-col gap-2 py-1">
          <div className="flex flex-col gap-1">
            <div className="flex justify-between text-[10px]">
              <span style={{ color: 'var(--text-muted)' }}>Hue</span>
              <span className="font-mono font-semibold">{hsv.h}°</span>
            </div>
            <input
              type="range"
              min={0}
              max={359}
              value={hsv.h}
              onChange={(e) => emitHsv({ ...hsvRef.current, h: Number(e.target.value) })}
              className="w-full h-2.5 rounded-full appearance-none cursor-pointer"
              style={{
                background:
                  'linear-gradient(to right, #FF0000, #FFFF00, #00FF00, #00FFFF, #0000FF, #FF00FF, #FF0000)',
              }}
            />
          </div>
          <div className="flex flex-col gap-1">
            <div className="flex justify-between text-[10px]">
              <span style={{ color: 'var(--text-muted)' }}>Saturation</span>
              <span className="font-mono font-semibold">{Math.round(hsv.s * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(hsv.s * 100)}
              onChange={(e) => emitHsv({ ...hsvRef.current, s: Number(e.target.value) / 100 })}
              className="w-full h-2.5 rounded-full appearance-none cursor-pointer"
              style={{
                background: `linear-gradient(to right, ${hsvToHex(hsv.h, 0, hsv.v)}, ${hsvToHex(hsv.h, 1, hsv.v)})`,
              }}
            />
          </div>
          <div className="flex flex-col gap-1">
            <div className="flex justify-between text-[10px]">
              <span style={{ color: 'var(--text-muted)' }}>Brightness</span>
              <span className="font-mono font-semibold">{Math.round(hsv.v * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(hsv.v * 100)}
              onChange={(e) => emitHsv({ ...hsvRef.current, v: Number(e.target.value) / 100 })}
              className="w-full h-2.5 rounded-full appearance-none cursor-pointer"
              style={{
                background: `linear-gradient(to right, #000000, ${hsvToHex(hsv.h, hsv.s, 1)})`,
              }}
            />
          </div>
          <div className="grid grid-cols-3 gap-1.5 pt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            {(
              [
                { label: 'R', val: curR, onChange: (n: number) => handleHexCommit(rgbToHex(n, curG, curB)) },
                { label: 'G', val: curG, onChange: (n: number) => handleHexCommit(rgbToHex(curR, n, curB)) },
                { label: 'B', val: curB, onChange: (n: number) => handleHexCommit(rgbToHex(curR, curG, n)) },
              ] as const
            ).map((ch) => (
              <label key={ch.label} className="flex flex-col gap-0.5 text-[9.5px] font-mono">
                <span style={{ color: 'var(--text-muted)' }}>{ch.label}</span>
                <input
                  type="number"
                  min={0}
                  max={255}
                  value={ch.val}
                  onChange={(e) => ch.onChange(Number(e.target.value))}
                  className="w-full px-1.5 py-0.5 rounded-lg border text-[10px] outline-none text-center"
                  style={{
                    background: 'var(--bg-canvas)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-main)',
                  }}
                />
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Live Color Name + Hex Input */}
      <div className="w-full flex items-center justify-between gap-1.5">
        <span
          className="text-[11px] font-semibold truncate flex-1"
          style={{ color: 'var(--text-main)' }}
          title={getColorName(currentHex)}
        >
          {getColorName(currentHex)}
        </span>
        <input
          type="text"
          value={hexInput}
          onChange={(e) => handleHexCommit(e.target.value)}
          className="w-[72px] px-1.5 py-0.5 rounded-lg border font-mono text-[10px] font-semibold outline-none text-center"
          style={{
            background: 'var(--bg-canvas)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-main)',
          }}
        />
      </div>

      {/* CSP Main / Sub Flip Ovals + Transparent (C) + Eyedropper */}
      <div className="w-full flex items-center justify-between gap-1.5 pt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
        <div className="flex items-center gap-1">
          {/* Primary / Secondary Flip */}
          <button
            type="button"
            onClick={() => {
              if (activeColorSlot === 'primary' && !isTransparentColor) swapColorSlots();
              else selectColorSlot('primary');
            }}
            className="w-7 h-5 rounded-full border-2 transition-transform hover:scale-105"
            style={{
              background: primaryColor,
              borderColor:
                activeColorSlot === 'primary' && !isTransparentColor
                  ? 'var(--accent)'
                  : 'var(--border-subtle)',
            }}
            title="Main Color (X to swap)"
          />
          <button
            type="button"
            onClick={() => {
              if (activeColorSlot === 'secondary' && !isTransparentColor) swapColorSlots();
              else selectColorSlot('secondary');
            }}
            className="w-7 h-5 rounded-full border-2 -ml-2 transition-transform hover:scale-105"
            style={{
              background: secondaryColor,
              borderColor:
                activeColorSlot === 'secondary' && !isTransparentColor
                  ? 'var(--accent)'
                  : 'var(--border-subtle)',
            }}
            title="Sub Color (X to swap)"
          />

          {/* Transparent Color (C) */}
          <button
            type="button"
            onClick={toggleTransparentColor}
            className="w-6 h-5 rounded-lg border-2 ml-1 transition-transform hover:scale-105"
            style={{
              backgroundImage:
                'linear-gradient(45deg, #ccc 25%, transparent 25%), linear-gradient(-45deg, #ccc 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #ccc 75%), linear-gradient(-45deg, transparent 75%, #ccc 75%)',
              backgroundSize: '6px 6px',
              backgroundPosition: '0 0, 0 3px, 3px -3px, -3px 0px',
              borderColor: isTransparentColor ? 'var(--accent)' : 'var(--border-subtle)',
            }}
            title="Transparent Color / Pen Eraser (C)"
          />
        </div>

        <button
          type="button"
          onClick={() => startEyedropper({ type: 'brush' })}
          className="p-1.5 rounded-lg border hover:opacity-80"
          style={{
            background: 'var(--bg-canvas)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--accent)',
          }}
          title="Pick Color from Screen (Hold Alt)"
        >
          <Pipette size={12} />
        </button>
      </div>

      {/* 4 Customizable Preset Swatches (Click to pick, Right-click to save current color!) */}
      <div className="w-full flex items-center justify-between gap-1.5">
        <span className="text-[9px] font-semibold uppercase" style={{ color: 'var(--text-muted)' }}>
          Presets
        </span>
        <div className="flex items-center gap-1.5">
          {presetColors.map((hex, idx) => {
            const active = !isTransparentColor && brushColor.toUpperCase() === hex.toUpperCase();
            return (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setBrushColor(hex);
                  ensureDrawingTool();
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setPresetColor(idx, currentHex);
                  showToast(`Saved ${getColorName(currentHex)} to Preset ${idx + 1}`);
                }}
                className="w-5 h-5 rounded-full border-2 transition-transform hover:scale-110"
                style={{
                  background: hex,
                  borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                }}
                title={`${getColorName(hex)} (${hex}) • Right-click to overwrite with current color`}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
};
