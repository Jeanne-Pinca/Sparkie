import React, { useRef } from 'react';
import { useCanvasStore } from '../store/useCanvasStore';

const PRESETS: { label: string; curve: [number, number, number, number] }[] = [
  { label: 'Soft', curve: [0.15, 0.65, 0.45, 0.95] },
  { label: 'Linear', curve: [0.33, 0.33, 0.67, 0.67] },
  { label: 'Firm', curve: [0.55, 0.08, 0.85, 0.38] },
  { label: 'S-Curve', curve: [0.45, 0.05, 0.55, 0.95] },
];

interface PressureCurveEditorProps {
  compact?: boolean;
  value?: [number, number, number, number];
  onChange?: (curve: [number, number, number, number]) => void;
  hideToggles?: boolean;
}

export const PressureCurveEditor: React.FC<PressureCurveEditorProps> = ({
  compact = false,
  value,
  onChange,
  hideToggles = false,
}) => {
  const storeCurve = useCanvasStore((s) => s.pressureCurve);
  const pressureAffectsSize = useCanvasStore((s) => s.pressureAffectsSize);
  const pressureAffectsOpacity = useCanvasStore((s) => s.pressureAffectsOpacity);
  const setStoreCurve = useCanvasStore((s) => s.setPressureCurve);
  const togglePressureAffectsSize = useCanvasStore((s) => s.togglePressureAffectsSize);
  const togglePressureAffectsOpacity = useCanvasStore((s) => s.togglePressureAffectsOpacity);

  const pressureCurve = value ?? storeCurve;
  const setPressureCurve = onChange ?? setStoreCurve;

  const svgRef = useRef<SVGSVGElement>(null);
  const draggingHandle = useRef<1 | 2 | null>(null);

  const [x1, y1, x2, y2] = pressureCurve;
  const W = compact ? 176 : 220;
  const H = compact ? 104 : 132;
  const pad = 10;
  const innerW = W - pad * 2;
  const innerH = H - pad * 2;

  const toSvgX = (nx: number) => pad + nx * innerW;
  const toSvgY = (ny: number) => pad + (1 - ny) * innerH;

  const updateHandleFromPointer = (clientX: number, clientY: number) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || !draggingHandle.current) return;
    const nx = Math.min(0.98, Math.max(0.02, (clientX - rect.left - pad) / innerW));
    const ny = Math.min(1, Math.max(0, 1 - (clientY - rect.top - pad) / innerH));
    if (draggingHandle.current === 1) {
      setPressureCurve([Number(nx.toFixed(2)), Number(ny.toFixed(2)), x2, y2]);
    } else {
      setPressureCurve([x1, y1, Number(nx.toFixed(2)), Number(ny.toFixed(2))]);
    }
  };

  const pathD = `M ${toSvgX(0)} ${toSvgY(0)} C ${toSvgX(x1)} ${toSvgY(y1)}, ${toSvgX(x2)} ${toSvgY(y2)}, ${toSvgX(1)} ${toSvgY(1)}`;

  return (
    <div className="flex flex-col gap-2 select-none">
      {/* Interactive SVG Cubic Bezier Graph */}
      <div
        className="rounded-xl border p-1.5 flex items-center justify-center"
        style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
      >
        <svg
          ref={svgRef}
          width={W}
          height={H}
          className="overflow-visible touch-none cursor-crosshair"
          onPointerMove={(e) => {
            if (draggingHandle.current) {
              e.stopPropagation();
              updateHandleFromPointer(e.clientX, e.clientY);
            }
          }}
          onPointerUp={() => {
            draggingHandle.current = null;
          }}
          onPointerCancel={() => {
            draggingHandle.current = null;
          }}
        >
          {/* 4x4 Grid */}
          {[0.25, 0.5, 0.75].map((g) => (
            <g key={g}>
              <line
                x1={toSvgX(g)}
                y1={toSvgY(0)}
                x2={toSvgX(g)}
                y2={toSvgY(1)}
                stroke="var(--border-subtle)"
                strokeWidth={1}
              />
              <line
                x1={toSvgX(0)}
                y1={toSvgY(g)}
                x2={toSvgX(1)}
                y2={toSvgY(g)}
                stroke="var(--border-subtle)"
                strokeWidth={1}
              />
            </g>
          ))}

          {/* Linear Reference Diagonal */}
          <line
            x1={toSvgX(0)}
            y1={toSvgY(0)}
            x2={toSvgX(1)}
            y2={toSvgY(1)}
            stroke="var(--border-subtle)"
            strokeDasharray="3 3"
            strokeWidth={1}
          />

          {/* Handle Guide Lines */}
          <line
            x1={toSvgX(0)}
            y1={toSvgY(0)}
            x2={toSvgX(x1)}
            y2={toSvgY(y1)}
            stroke="var(--accent)"
            strokeOpacity={0.35}
            strokeWidth={1}
          />
          <line
            x1={toSvgX(1)}
            y1={toSvgY(1)}
            x2={toSvgX(x2)}
            y2={toSvgY(y2)}
            stroke="var(--accent)"
            strokeOpacity={0.35}
            strokeWidth={1}
          />

          {/* Active Pressure Curve */}
          <path d={pathD} fill="none" stroke="var(--accent)" strokeWidth={2.2} strokeLinecap="round" />

          {/* Control Point 1 */}
          <circle
            cx={toSvgX(x1)}
            cy={toSvgY(y1)}
            r={6}
            fill="var(--bg-surface)"
            stroke="var(--accent)"
            strokeWidth={2}
            className="cursor-grab active:cursor-grabbing"
            onPointerDown={(e) => {
              e.stopPropagation();
              draggingHandle.current = 1;
              svgRef.current?.setPointerCapture(e.pointerId);
            }}
          />

          {/* Control Point 2 */}
          <circle
            cx={toSvgX(x2)}
            cy={toSvgY(y2)}
            r={6}
            fill="var(--bg-surface)"
            stroke="var(--accent)"
            strokeWidth={2}
            className="cursor-grab active:cursor-grabbing"
            onPointerDown={(e) => {
              e.stopPropagation();
              draggingHandle.current = 2;
              svgRef.current?.setPointerCapture(e.pointerId);
            }}
          />
        </svg>
      </div>

      {/* 1-Click Presets */}
      <div className="grid grid-cols-4 gap-1">
        {PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => setPressureCurve(p.curve)}
            className="py-1 rounded-lg border text-[9px] font-semibold hover:opacity-85 transition-opacity"
            style={{
              background: 'var(--bg-canvas)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-main)',
            }}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Pen Pressure Dynamics Toggles (hidden when embedded in per-parameter Dynamics) */}
      {!hideToggles && (
        <div className="grid grid-cols-2 gap-1.5 text-[10px]">
          <label
            className="flex items-center justify-between px-2 py-1 rounded-lg border cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <span>Size</span>
            <input
              type="checkbox"
              checked={pressureAffectsSize}
              onChange={togglePressureAffectsSize}
              className="w-3.5 h-3.5 accent-[var(--accent)]"
            />
          </label>
          <label
            className="flex items-center justify-between px-2 py-1 rounded-lg border cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <span>Opacity</span>
            <input
              type="checkbox"
              checked={pressureAffectsOpacity}
              onChange={togglePressureAffectsOpacity}
              className="w-3.5 h-3.5 accent-[var(--accent)]"
            />
          </label>
        </div>
      )}
    </div>
  );
};
