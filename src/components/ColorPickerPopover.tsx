import React, { useEffect, useRef, useState } from 'react';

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
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];

  const toHex = (n: number) =>
    Math.round((n + m) * 255)
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Compact CSP-style HSV Color Picker popover (Saturation/Value square + Hue bar + Hex input).
 */
export const ColorPickerPopover: React.FC<ColorPickerPopoverProps> = ({
  color,
  onChange,
  title,
  onClose,
}) => {
  const [hsv, setHsv] = useState(() => hexToHsv(color));
  const [hexInput, setHexInput] = useState(color.toUpperCase());
  const svRef = useRef<HTMLDivElement>(null);
  const draggingSv = useRef(false);

  useEffect(() => {
    setHsv(hexToHsv(color));
    setHexInput(color.toUpperCase());
  }, [color]);

  const updateSv = (clientX: number, clientY: number) => {
    const rect = svRef.current?.getBoundingClientRect();
    if (!rect) return;
    const s = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const v = 1 - Math.min(1, Math.max(0, (clientY - rect.top) / rect.height));
    const next = { ...hsv, s, v };
    setHsv(next);
    const hex = hsvToHex(next.h, next.s, next.v);
    setHexInput(hex);
    onChange(hex);
  };

  const handleHueChange = (h: number) => {
    const next = { ...hsv, h };
    setHsv(next);
    const hex = hsvToHex(next.h, next.s, next.v);
    setHexInput(hex);
    onChange(hex);
  };

  const handleHexCommit = (val: string) => {
    setHexInput(val);
    if (/^#[0-9A-Fa-f]{6}$/.test(val)) {
      onChange(val.toUpperCase());
    }
  };

  const pureHueHex = hsvToHex(hsv.h, 1, 1);

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="glass-panel rounded-2xl p-3 w-52 flex flex-col gap-2.5 shadow-2xl"
      style={{ background: 'var(--bg-surface)' }}
    >
      {title && (
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold" style={{ color: 'var(--text-main)' }}>
            {title}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="text-[11px] px-1.5 py-0.5 rounded-md hover:opacity-75"
            style={{ color: 'var(--text-muted)' }}
          >
            Done
          </button>
        </div>
      )}

      {/* Saturation / Value Square */}
      <div
        ref={svRef}
        onPointerDown={(e) => {
          draggingSv.current = true;
          updateSv(e.clientX, e.clientY);
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (draggingSv.current) updateSv(e.clientX, e.clientY);
        }}
        onPointerUp={() => {
          draggingSv.current = false;
        }}
        className="relative w-full h-36 rounded-xl overflow-hidden cursor-crosshair touch-none border"
        style={{
          borderColor: 'var(--border-subtle)',
          background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, ${pureHueHex})`,
        }}
      >
        <div
          className="absolute w-3.5 h-3.5 rounded-full border-2 border-white shadow-md -translate-x-1/2 -translate-y-1/2 pointer-events-none"
          style={{
            left: `${hsv.s * 100}%`,
            top: `${(1 - hsv.v) * 100}%`,
            background: color,
            boxShadow: '0 0 0 1px rgba(0,0,0,0.45)',
          }}
        />
      </div>

      {/* Rainbow Hue Bar */}
      <input
        type="range"
        min={0}
        max={359}
        value={hsv.h}
        onChange={(e) => handleHueChange(Number(e.target.value))}
        className="w-full h-3 rounded-full appearance-none cursor-pointer"
        style={{
          background:
            'linear-gradient(to right, #FF0000, #FFFF00, #00FF00, #00FFFF, #0000FF, #FF00FF, #FF0000)',
        }}
      />

      {/* Hex Preview & Input */}
      <div className="flex items-center gap-2">
        <span
          className="w-6 h-6 rounded-lg border shrink-0"
          style={{ background: color, borderColor: 'var(--border-subtle)' }}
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
