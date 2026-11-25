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

const WHEEL_SIZE = 166;
const RING_THICKNESS = 18;
const INNER_SQUARE = 88;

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

  const [hsv, setHsv] = useState(() => hexToHsv(brushColor));
  const [hexInput, setHexInput] = useState(brushColor.toUpperCase());

  const hsvRef = useRef(hsv);
  const lastEmittedRef = useRef(brushColor.toUpperCase());
  const wheelRef = useRef<HTMLDivElement>(null);
  const svRef = useRef<HTMLDivElement>(null);
  const dragMode = useRef<'ring' | 'sv' | null>(null);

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
      {/* CSP Color Wheel */}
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
              className="absolute w-3 h-3 rounded-full border-2 border-white -translate-x-1/2 -translate-y-1/2 pointer-events-none"
              style={{
                left: `${hsv.s * 100}%`,
                top: `${(1 - hsv.v) * 100}%`,
                background: currentHex,
                boxShadow: '0 0 0 1.5px rgba(0,0,0,0.55)',
              }}
            />
          </div>
        </div>

        <div
          className="absolute w-3.5 h-3.5 rounded-full border-2 border-white -translate-x-1/2 -translate-y-1/2 pointer-events-none"
          style={{
            left: handleX,
            top: handleY,
            background: pureHueHex,
            boxShadow: '0 0 0 1.5px rgba(0,0,0,0.45)',
          }}
        />
      </div>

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
