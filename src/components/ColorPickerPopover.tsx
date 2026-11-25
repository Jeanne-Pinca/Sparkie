import React, { useEffect, useRef, useState } from 'react';
import { getColorName } from '../utils/colorNames';

interface ColorPickerPopoverProps {
  color: string;
  onChange: (hex: string) => void;
  title?: string;
  onClose: () => void;
}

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
  let r = 0, g = 0, b = 0;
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

const WHEEL_SIZE = 188;
const RING_THICKNESS = 20;
const INNER_SQUARE = 100;

/**
 * Iconic Clip Studio Paint Color Wheel:
 * Outer Hue Ring + Inner Saturation/Value Square + Live Artist Color Name + Hex Input.
 */
export const ColorPickerPopover: React.FC<ColorPickerPopoverProps> = ({
  color,
  onChange,
  title,
  onClose,
}) => {
  const [hsv, setHsv] = useState(() => hexToHsv(color));
  const [hexInput, setHexInput] = useState(color.toUpperCase());

  const hsvRef = useRef(hsv);
  const lastEmittedRef = useRef(color.toUpperCase());
  const wheelRef = useRef<HTMLDivElement>(null);
  const svRef = useRef<HTMLDivElement>(null);
  const dragMode = useRef<'ring' | 'sv' | null>(null);

  useEffect(() => {
    const upper = color.toUpperCase();
    if (upper === lastEmittedRef.current) return;
    lastEmittedRef.current = upper;
    const parsed = hexToHsv(upper);
    hsvRef.current = parsed;
    setHsv(parsed);
    setHexInput(upper);
  }, [color]);

  const emitHsv = (next: { h: number; s: number; v: number }) => {
    hsvRef.current = next;
    setHsv(next);
    const hex = hsvToHex(next.h, next.s, next.v);
    lastEmittedRef.current = hex;
    setHexInput(hex);
    onChange(hex);
  };

  const updateRingFromPoint = (clientX: number, clientY: number) => {
    const rect = wheelRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    // Match conic-gradient (0deg at top, clockwise)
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

  const handleHexCommit = (val: string) => {
    setHexInput(val);
    if (/^#[0-9A-Fa-f]{6}$/.test(val)) {
      const upper = val.toUpperCase();
      const parsed = hexToHsv(upper);
      hsvRef.current = parsed;
      setHsv(parsed);
      lastEmittedRef.current = upper;
      onChange(upper);
    }
  };

  const pureHueHex = hsvToHex(hsv.h, 1, 1);
  const currentHex = hsvToHex(hsv.h, hsv.s, hsv.v);

  // Position of hue handle on outer ring
  const ringRadius = WHEEL_SIZE / 2 - RING_THICKNESS / 2;
  const rad = ((hsv.h - 90) * Math.PI) / 180;
  const handleX = WHEEL_SIZE / 2 + Math.cos(rad) * ringRadius;
  const handleY = WHEEL_SIZE / 2 + Math.sin(rad) * ringRadius;

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="glass-panel rounded-2xl p-3.5 w-60 flex flex-col items-center gap-3 shadow-2xl select-none"
      style={{ background: 'var(--bg-surface)' }}
    >
      {/* Header */}
      <div className="w-full flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-bold truncate" style={{ color: 'var(--text-main)' }}>
            {getColorName(currentHex)}
          </div>
          {title && (
            <div className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
              {title}
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-[11px] px-2 py-0.5 rounded-lg hover:opacity-75 shrink-0 font-medium"
          style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
        >
          Done
        </button>
      </div>

      {/* CSP Outer Hue Ring + Inner SV Square */}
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
        className="relative rounded-full flex items-center justify-center cursor-pointer touch-none"
        style={{
          width: WHEEL_SIZE,
          height: WHEEL_SIZE,
          background:
            'conic-gradient(#FF0000, #FFFF00, #00FF00, #00FFFF, #0000FF, #FF00FF, #FF0000)',
          boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.1)',
        }}
      >
        {/* Inner Surface Cutout */}
        <div
          className="rounded-full flex items-center justify-center"
          style={{
            width: WHEEL_SIZE - RING_THICKNESS * 2,
            height: WHEEL_SIZE - RING_THICKNESS * 2,
            background: 'var(--bg-surface)',
          }}
        >
          {/* Inner Saturation/Value Square */}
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
        </div>

        {/* Outer Hue Ring Thumb */}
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

      {/* Hex Preview & Input */}
      <div className="w-full flex items-center gap-2">
        <span
          className="w-6 h-6 rounded-lg border shrink-0"
          style={{ background: currentHex, borderColor: 'var(--border-subtle)' }}
        />
        <input
          type="text"
          value={hexInput}
          onChange={(e) => handleHexCommit(e.target.value)}
          className="w-full px-2 py-1 rounded-lg border font-mono text-xs outline-none"
          style={{
            background: 'var(--bg-canvas)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-main)',
          }}
        />
      </div>
    </div>
  );
};
