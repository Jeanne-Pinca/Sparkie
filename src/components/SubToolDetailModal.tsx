import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CircleDot,
  Droplets,
  Eye,
  EyeOff,
  Sliders,
  Sparkles,
  Wand2,
  Wrench,
  X,
} from 'lucide-react';
import { useCanvasStore } from '../store/useCanvasStore';
import { PressureCurveEditor } from './PressureCurveEditor';
import type { BrushDynamicsConfig, ToolPropId } from '../types/canvas';

interface SubToolDetailModalProps {
  open: boolean;
  onClose: () => void;
  toolLabel: string;
}

type DetailCategory = 'size' | 'ink' | 'tip' | 'texture' | 'correction';

const CATEGORIES: { id: DetailCategory; label: string; icon: React.ReactNode }[] = [
  { id: 'size', label: 'Brush Size', icon: <CircleDot size={13} /> },
  { id: 'ink', label: 'Ink & Mixing', icon: <Droplets size={13} /> },
  { id: 'tip', label: 'Brush Tip', icon: <Sparkles size={13} /> },
  { id: 'texture', label: 'Texture', icon: <Sliders size={13} /> },
  { id: 'correction', label: 'Correction & Taper', icon: <Wand2 size={13} /> },
];

export const SubToolDetailModal: React.FC<SubToolDetailModalProps> = ({
  open,
  onClose,
  toolLabel,
}) => {
  const [category, setCategory] = useState<DetailCategory>('size');

  const brushSize = useCanvasStore((s) => s.brushSize);
  const brushOpacity = useCanvasStore((s) => s.brushOpacity);
  const brushDensity = useCanvasStore((s) => s.brushDensity);
  const brushHardness = useCanvasStore((s) => s.brushHardness);
  const brushTexture = useCanvasStore((s) => s.brushTexture);
  const oilPaintAmount = useCanvasStore((s) => s.oilPaintAmount);
  const oilColorStretch = useCanvasStore((s) => s.oilColorStretch);
  const subColorMix = useCanvasStore((s) => s.subColorMix);
  const brushThickness = useCanvasStore((s) => s.brushThickness);
  const brushAngle = useCanvasStore((s) => s.brushAngle);
  const brushFollowDirection = useCanvasStore((s) => s.brushFollowDirection);
  const brushSpacing = useCanvasStore((s) => s.brushSpacing);
  const stabilization = useCanvasStore((s) => s.stabilization);
  const startTaper = useCanvasStore((s) => s.startTaper);
  const endTaper = useCanvasStore((s) => s.endTaper);
  const sizeDynamics = useCanvasStore((s) => s.sizeDynamics);
  const opacityDynamics = useCanvasStore((s) => s.opacityDynamics);
  const densityDynamics = useCanvasStore((s) => s.densityDynamics);
  const paintAmountDynamics = useCanvasStore((s) => s.paintAmountDynamics);
  const visibleToolProps = useCanvasStore((s) => s.visibleToolProps);

  const setBrushSize = useCanvasStore((s) => s.setBrushSize);
  const setBrushOpacity = useCanvasStore((s) => s.setBrushOpacity);
  const setBrushDensity = useCanvasStore((s) => s.setBrushDensity);
  const setBrushHardness = useCanvasStore((s) => s.setBrushHardness);
  const setBrushTexture = useCanvasStore((s) => s.setBrushTexture);
  const setOilPaintAmount = useCanvasStore((s) => s.setOilPaintAmount);
  const setOilColorStretch = useCanvasStore((s) => s.setOilColorStretch);
  const setSubColorMix = useCanvasStore((s) => s.setSubColorMix);
  const setBrushThickness = useCanvasStore((s) => s.setBrushThickness);
  const setBrushAngle = useCanvasStore((s) => s.setBrushAngle);
  const toggleBrushFollowDirection = useCanvasStore((s) => s.toggleBrushFollowDirection);
  const setBrushSpacing = useCanvasStore((s) => s.setBrushSpacing);
  const setStabilization = useCanvasStore((s) => s.setStabilization);
  const setStartTaper = useCanvasStore((s) => s.setStartTaper);
  const setEndTaper = useCanvasStore((s) => s.setEndTaper);
  const setSizeDynamics = useCanvasStore((s) => s.setSizeDynamics);
  const setOpacityDynamics = useCanvasStore((s) => s.setOpacityDynamics);
  const setDensityDynamics = useCanvasStore((s) => s.setDensityDynamics);
  const setPaintAmountDynamics = useCanvasStore((s) => s.setPaintAmountDynamics);
  const toggleToolPropVisible = useCanvasStore((s) => s.toggleToolPropVisible);

  if (!open) return null;

  const renderEye = (propId: ToolPropId) => {
    const pinned = visibleToolProps.includes(propId);
    return (
      <button
        type="button"
        onClick={() => toggleToolPropVisible(propId)}
        className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0 transition-all hover:bg-black/5"
        style={{ color: pinned ? 'var(--accent)' : 'var(--text-muted)', opacity: pinned ? 1 : 0.4 }}
        title={pinned ? 'Pinned in Tool Property (click to hide)' : 'Hidden from Tool Property (click to pin)'}
      >
        {pinned ? <Eye size={13} /> : <EyeOff size={13} />}
      </button>
    );
  };

  const renderDynamicsBox = (
    title: string,
    cfg: BrushDynamicsConfig,
    onChange: (patch: Partial<BrushDynamicsConfig>) => void
  ) => (
    <div
      className="p-3 rounded-2xl border flex flex-col gap-2"
      style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
    >
      <span className="text-[11px] font-bold" style={{ color: 'var(--text-main)' }}>
        {title}
      </span>
      <div className="flex items-center gap-4 text-[11px]">
        <label className="flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            checked={cfg.penPressure}
            onChange={(e) => onChange({ penPressure: e.target.checked })}
            className="w-3.5 h-3.5 accent-[var(--accent)]"
          />
          <span>Pen Pressure</span>
        </label>
        <label className="flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            checked={cfg.velocity}
            onChange={(e) => onChange({ velocity: e.target.checked })}
            className="w-3.5 h-3.5 accent-[var(--accent)]"
          />
          <span>Velocity</span>
        </label>
      </div>
      <div className="flex flex-col gap-0.5 pt-0.5">
        <div className="flex justify-between text-[10px]">
          <span style={{ color: 'var(--text-muted)' }}>Minimum Value</span>
          <span className="font-mono font-semibold">{Math.round(cfg.minValue * 100)}%</span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(cfg.minValue * 100)}
          onChange={(e) => onChange({ minValue: Number(e.target.value) / 100 })}
          className="w-full accent-[var(--accent)] h-1.5 cursor-pointer"
        />
      </div>
      {(cfg.penPressure || cfg.velocity) && (
        <div className="pt-1">
          <PressureCurveEditor
            compact
            hideToggles
            value={cfg.curve}
            onChange={(curve) => onChange({ curve })}
          />
        </div>
      )}
    </div>
  );

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/35 backdrop-blur-[2px] p-4 select-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl h-[500px] max-h-[85vh] rounded-3xl border shadow-2xl flex overflow-hidden"
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        {/* Left CSP Category Sidebar */}
        <aside
          className="w-44 shrink-0 border-r p-3 flex flex-col gap-1"
          style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2 px-2 py-2 mb-1">
            <div
              className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0"
              style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <Wrench size={14} />
            </div>
            <div className="min-w-0">
              <h2 className="text-xs font-bold leading-tight truncate">Sub Tool Detail</h2>
              <p className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                {toolLabel}
              </p>
            </div>
          </div>

          {CATEGORIES.map((c) => {
            const active = category === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategory(c.id)}
                className="flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold transition-all text-left"
                style={{
                  background: active ? 'var(--accent-soft)' : 'transparent',
                  color: active ? 'var(--accent)' : 'var(--text-main)',
                }}
              >
                {c.icon}
                <span>{c.label}</span>
              </button>
            );
          })}

          <div
            className="mt-auto p-2.5 rounded-xl border text-[10px] leading-relaxed"
            style={{
              background: 'var(--bg-canvas)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-muted)',
            }}
          >
            Click the <Eye size={10} className="inline mx-0.5" style={{ color: 'var(--accent)' }} /> icon next to any parameter to pin or hide it in <b>Tool Property</b>.
          </div>
        </aside>

        {/* Right Detail Panel */}
        <div className="flex-1 flex flex-col min-w-0">
          <div
            className="h-11 px-5 border-b flex items-center justify-between shrink-0"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              {CATEGORIES.find((c) => c.id === category)?.label}
            </h3>
            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 rounded-full border flex items-center justify-center hover:opacity-75"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
            >
              <X size={13} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-3.5 text-xs">
            {/* 1. BRUSH SIZE */}
            {category === 'size' && (
              <>
                <div className="flex items-center gap-2">
                  {renderEye('brushSize')}
                  <div className="flex-1 flex flex-col gap-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="font-semibold">Brush Size</span>
                      <span className="font-mono font-semibold">{brushSize}px</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={300}
                      value={brushSize}
                      onChange={(e) => setBrushSize(Number(e.target.value))}
                      className="w-full accent-[var(--accent)] h-1.5 cursor-pointer"
                    />
                  </div>
                </div>

                {renderDynamicsBox('Brush Size Dynamics', sizeDynamics, setSizeDynamics)}
              </>
            )}

            {/* 2. INK & COLOR MIXING */}
            {category === 'ink' && (
              <>
                <div className="flex items-center gap-2">
                  {renderEye('opacity')}
                  <div className="flex-1 flex flex-col gap-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="font-semibold">Opacity</span>
                      <span className="font-mono font-semibold">{Math.round(brushOpacity * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={5}
                      max={100}
                      value={Math.round(brushOpacity * 100)}
                      onChange={(e) => setBrushOpacity(Number(e.target.value) / 100)}
                      className="w-full accent-[var(--accent)] h-1.5 cursor-pointer"
                    />
                  </div>
                </div>
                {renderDynamicsBox('Opacity Dynamics', opacityDynamics, setOpacityDynamics)}

                <div className="flex items-center gap-2 pt-1">
                  {renderEye('density')}
                  <div className="flex-1 flex flex-col gap-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="font-semibold">Brush Density</span>
                      <span className="font-mono font-semibold">{Math.round(brushDensity * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={5}
                      max={100}
                      value={Math.round(brushDensity * 100)}
                      onChange={(e) => setBrushDensity(Number(e.target.value) / 100)}
                      className="w-full accent-[var(--accent)] h-1.5 cursor-pointer"
                    />
                  </div>
                </div>
                {renderDynamicsBox('Brush Density Dynamics', densityDynamics, setDensityDynamics)}

                <div className="flex items-center gap-2 pt-1">
                  {renderEye('paintAmount')}
                  <div className="flex-1 flex flex-col gap-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="font-semibold">Amount of Paint</span>
                      <span className="font-mono font-semibold">{Math.round(oilPaintAmount * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(oilPaintAmount * 100)}
                      onChange={(e) => setOilPaintAmount(Number(e.target.value) / 100)}
                      className="w-full accent-[var(--accent)] h-1.5 cursor-pointer"
                    />
                  </div>
                </div>
                {renderDynamicsBox('Amount of Paint Dynamics', paintAmountDynamics, setPaintAmountDynamics)}

                <div className="flex items-center gap-2">
                  {renderEye('colorStretch')}
                  <div className="flex-1 flex flex-col gap-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="font-semibold">Color Stretch</span>
                      <span className="font-mono font-semibold">{Math.round(oilColorStretch * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(oilColorStretch * 100)}
                      onChange={(e) => setOilColorStretch(Number(e.target.value) / 100)}
                      className="w-full accent-[var(--accent)] h-1.5 cursor-pointer"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {renderEye('subColorMix')}
                  <div className="flex-1 flex flex-col gap-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="font-semibold">Sub-Color Mix</span>
                      <span className="font-mono font-semibold">{Math.round(subColorMix * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(subColorMix * 100)}
                      onChange={(e) => setSubColorMix(Number(e.target.value) / 100)}
                      className="w-full accent-[var(--accent)] h-1.5 cursor-pointer"
                    />
                  </div>
                </div>
              </>
            )}

            {/* 3. BRUSH TIP */}
            {category === 'tip' && (
              <>
                {/* Live Brush Tip Shape Preview */}
                <div
                  className="h-24 rounded-2xl border flex items-center justify-center"
                  style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                >
                  <div
                    className="rounded-full transition-all"
                    style={{
                      width: 52,
                      height: Math.max(6, Math.round(52 * brushThickness)),
                      transform: `rotate(${brushAngle}deg)`,
                      background: 'var(--accent)',
                      filter: `blur(${Math.round((1 - brushHardness) * 5)}px)`,
                    }}
                  />
                </div>

                <div className="flex items-center gap-2">
                  {renderEye('hardness')}
                  <div className="flex-1 flex flex-col gap-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="font-semibold">Hardness</span>
                      <span className="font-mono font-semibold">{Math.round(brushHardness * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(brushHardness * 100)}
                      onChange={(e) => setBrushHardness(Number(e.target.value) / 100)}
                      className="w-full accent-[var(--accent)] h-1.5 cursor-pointer"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {renderEye('thickness')}
                  <div className="flex-1 flex flex-col gap-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="font-semibold">Thickness (Round → Flat)</span>
                      <span className="font-mono font-semibold">{Math.round(brushThickness * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={100}
                      value={Math.round(brushThickness * 100)}
                      onChange={(e) => setBrushThickness(Number(e.target.value) / 100)}
                      className="w-full accent-[var(--accent)] h-1.5 cursor-pointer"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {renderEye('angle')}
                  <div className="flex-1 flex flex-col gap-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="font-semibold">Tip Angle</span>
                      <span className="font-mono font-semibold">{brushAngle}°</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={180}
                      value={brushAngle}
                      onChange={(e) => setBrushAngle(Number(e.target.value))}
                      className="w-full accent-[var(--accent)] h-1.5 cursor-pointer"
                    />
                  </div>
                </div>

                <label
                  className="flex items-center justify-between p-2.5 rounded-xl border cursor-pointer ml-8"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <span className="text-[11px] font-medium">Rotate Tip Along Stroke Direction</span>
                  <input
                    type="checkbox"
                    checked={brushFollowDirection}
                    onChange={toggleBrushFollowDirection}
                    className="w-3.5 h-3.5 accent-[var(--accent)]"
                  />
                </label>

                <div className="flex items-center gap-2">
                  {renderEye('spacing')}
                  <div className="flex-1 flex flex-col gap-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="font-semibold">Stroke Gap / Spacing</span>
                      <span className="font-mono font-semibold">{Math.round(brushSpacing * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={5}
                      max={100}
                      value={Math.round(brushSpacing * 100)}
                      onChange={(e) => setBrushSpacing(Number(e.target.value) / 100)}
                      className="w-full accent-[var(--accent)] h-1.5 cursor-pointer"
                    />
                  </div>
                </div>
              </>
            )}

            {/* 4. TEXTURE */}
            {category === 'texture' && (
              <div className="flex items-center gap-2">
                {renderEye('texture')}
                <div className="flex-1 flex flex-col gap-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="font-semibold">Paper / Canvas Texture Density</span>
                    <span className="font-mono font-semibold">{Math.round(brushTexture * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(brushTexture * 100)}
                    onChange={(e) => setBrushTexture(Number(e.target.value) / 100)}
                    className="w-full accent-[var(--accent)] h-1.5 cursor-pointer"
                  />
                </div>
              </div>
            )}

            {/* 5. CORRECTION & TAPER */}
            {category === 'correction' && (
              <>
                <div className="flex items-center gap-2">
                  {renderEye('stabilization')}
                  <div className="flex-1 flex flex-col gap-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="font-semibold">Stabilization</span>
                      <span className="font-mono font-semibold">{stabilization}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={stabilization}
                      onChange={(e) => setStabilization(Number(e.target.value))}
                      className="w-full accent-[var(--accent)] h-1.5 cursor-pointer"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {renderEye('taper')}
                  <div className="flex-1 grid grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="font-semibold">Starting Taper</span>
                        <span className="font-mono font-semibold">{Math.round(startTaper * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round(startTaper * 100)}
                        onChange={(e) => setStartTaper(Number(e.target.value) / 100)}
                        className="w-full accent-[var(--accent)] h-1.5 cursor-pointer"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="font-semibold">Ending Taper</span>
                        <span className="font-mono font-semibold">{Math.round(endTaper * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round(endTaper * 100)}
                        onChange={(e) => setEndTaper(Number(e.target.value) / 100)}
                        className="w-full accent-[var(--accent)] h-1.5 cursor-pointer"
                      />
                    </div>
                  </div>
                </div>

                <div
                  className="p-3 rounded-2xl border flex flex-col gap-2 mt-1"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <span className="text-[11px] font-bold">Pen Pressure Curve</span>
                  <PressureCurveEditor compact />
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
