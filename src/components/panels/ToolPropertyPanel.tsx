import React, { useState } from 'react';
import {
  Activity,
  BookmarkPlus,
  ChevronDown,
  ChevronRight,
  Eraser,
  Minus,
  PaintBucket,
  Plus,
  SquareDashed,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { useCanvasStore } from '../../store/useCanvasStore';
import { PressureCurveEditor } from '../PressureCurveEditor';
import { SubToolDetailModal } from '../SubToolDetailModal';
import type { BrushDynamicsConfig, BrushType, ToolPropId } from '../../types/canvas';

const BRUSH_TOOLS: BrushType[] = [
  'fountain',
  'pencil',
  'denseSketch',
  'soft',
  'oil',
  'highlighter',
  'dotted',
];

function getToolDisplayName(tool: string): string {
  switch (tool) {
    case 'fountain':
      return 'Ballpoint Pen';
    case 'pencil':
      return 'Graphite Pencil';
    case 'denseSketch':
      return 'Dense Sketch';
    case 'soft':
      return 'Soft Brush';
    case 'oil':
      return 'Impasto Oil';
    case 'highlighter':
      return 'Highlighter';
    case 'dotted':
      return 'Dotted Pen';
    case 'eraser':
      return 'Eraser';
    case 'lasso':
      return 'Lasso Selection';
    case 'liquify':
      return 'Liquify';
    case 'select':
      return 'Select & Move';
    case 'hand':
      return 'Pan Hand';
    case 'note':
      return 'Sticky Note';
    case 'text':
      return 'Floating Text';
    case 'palette':
      return 'Palette Card';
    default:
      return tool;
  }
}

export const ToolPropertyPanel: React.FC = () => {
  const [savingPreset, setSavingPreset] = useState(false);
  const [presetDraft, setPresetDraft] = useState('');
  const [showPressureCurve, setShowPressureCurve] = useState(false);
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [openDynamics, setOpenDynamics] = useState<'size' | 'opacity' | 'density' | null>(null);

  const tool = useCanvasStore((s) => s.tool);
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
  const brushSpacing = useCanvasStore((s) => s.brushSpacing);
  const startTaper = useCanvasStore((s) => s.startTaper);
  const endTaper = useCanvasStore((s) => s.endTaper);
  const sizeDynamics = useCanvasStore((s) => s.sizeDynamics);
  const opacityDynamics = useCanvasStore((s) => s.opacityDynamics);
  const densityDynamics = useCanvasStore((s) => s.densityDynamics);
  const visibleToolProps = useCanvasStore((s) => s.visibleToolProps);
  const stabilization = useCanvasStore((s) => s.stabilization);
  const eraserMode = useCanvasStore((s) => s.eraserMode);
  const lassoMode = useCanvasStore((s) => s.lassoMode);
  const liquifyMode = useCanvasStore((s) => s.liquifyMode);
  const liquifySize = useCanvasStore((s) => s.liquifySize);
  const liquifyStrength = useCanvasStore((s) => s.liquifyStrength);
  const liquifyOpacity = useCanvasStore((s) => s.liquifyOpacity);
  const selectionRegion = useCanvasStore((s) => s.selectionRegion);
  const savedBrushPresets = useCanvasStore((s) => s.savedBrushPresets);
  const activeBrushPresetId = useCanvasStore((s) => s.activeBrushPresetId);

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
  const setBrushSpacing = useCanvasStore((s) => s.setBrushSpacing);
  const setStartTaper = useCanvasStore((s) => s.setStartTaper);
  const setEndTaper = useCanvasStore((s) => s.setEndTaper);
  const setSizeDynamics = useCanvasStore((s) => s.setSizeDynamics);
  const setOpacityDynamics = useCanvasStore((s) => s.setOpacityDynamics);
  const setDensityDynamics = useCanvasStore((s) => s.setDensityDynamics);
  const setStabilization = useCanvasStore((s) => s.setStabilization);
  const setEraserMode = useCanvasStore((s) => s.setEraserMode);
  const setLassoMode = useCanvasStore((s) => s.setLassoMode);
  const setLiquifyMode = useCanvasStore((s) => s.setLiquifyMode);
  const setLiquifySize = useCanvasStore((s) => s.setLiquifySize);
  const setLiquifyStrength = useCanvasStore((s) => s.setLiquifyStrength);
  const setLiquifyOpacity = useCanvasStore((s) => s.setLiquifyOpacity);
  const fillSelection = useCanvasStore((s) => s.fillSelection);
  const eraseSelection = useCanvasStore((s) => s.eraseSelection);
  const clearSelection = useCanvasStore((s) => s.clearSelection);
  const clearStrokes = useCanvasStore((s) => s.clearStrokes);
  const saveBrushPreset = useCanvasStore((s) => s.saveBrushPreset);

  const isBrush = BRUSH_TOOLS.includes(tool as BrushType);
  const activePreset = savedBrushPresets.find((p) => p.id === activeBrushPresetId);
  const isPropVisible = (id: ToolPropId) => visibleToolProps.includes(id);

  const renderDynamicsToggle = (
    key: 'size' | 'opacity' | 'density',
    cfg: BrushDynamicsConfig
  ) => {
    const active = cfg.penPressure || cfg.velocity;
    const isOpen = openDynamics === key;
    return (
      <button
        type="button"
        onClick={() => setOpenDynamics(isOpen ? null : key)}
        className="w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-all hover:opacity-90"
        style={{
          background: isOpen || active ? 'var(--accent-soft)' : 'var(--bg-canvas)',
          borderColor: isOpen || active ? 'var(--accent)' : 'var(--border-subtle)',
          color: isOpen || active ? 'var(--accent)' : 'var(--text-muted)',
        }}
        title="Dynamics (Pen Pressure, Velocity & Minimum Value)"
      >
        <Activity size={10} />
      </button>
    );
  };

  const renderDynamicsInlinePopover = (
    cfg: BrushDynamicsConfig,
    onChange: (patch: Partial<BrushDynamicsConfig>) => void
  ) => (
    <div
      className="p-2 rounded-xl border flex flex-col gap-1.5 mt-1 text-[10px]"
      style={{ background: 'var(--bg-canvas)', borderColor: 'var(--accent)' }}
    >
      <div className="flex items-center justify-between gap-2">
        <label className="flex items-center gap-1 cursor-pointer">
          <input
            type="checkbox"
            checked={cfg.penPressure}
            onChange={(e) => onChange({ penPressure: e.target.checked })}
            className="w-3 h-3 accent-[var(--accent)]"
          />
          <span>Pressure</span>
        </label>
        <label className="flex items-center gap-1 cursor-pointer">
          <input
            type="checkbox"
            checked={cfg.velocity}
            onChange={(e) => onChange({ velocity: e.target.checked })}
            className="w-3 h-3 accent-[var(--accent)]"
          />
          <span>Velocity</span>
        </label>
      </div>
      <div className="flex flex-col gap-0.5">
        <div className="flex justify-between">
          <span style={{ color: 'var(--text-muted)' }}>Min Value</span>
          <span className="font-mono font-semibold">{Math.round(cfg.minValue * 100)}%</span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(cfg.minValue * 100)}
          onChange={(e) => onChange({ minValue: Number(e.target.value) / 100 })}
          className="w-full accent-[var(--accent)] h-1 cursor-pointer"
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

  const commitPreset = () => {
    if (!presetDraft.trim()) return;
    saveBrushPreset(presetDraft.trim());
    setPresetDraft('');
    setSavingPreset(false);
  };

  return (
    <div className="flex flex-col gap-2.5 select-none text-xs">
      {/* Active Tool Badge */}
      <div
        className="flex items-center justify-between px-2 py-1 rounded-lg border"
        style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
      >
        <span className="font-semibold text-[11px] truncate">
          {activePreset ? activePreset.name : getToolDisplayName(tool)}
        </span>
        {(isBrush || tool === 'eraser') && (
          <span
            className="w-4 h-4 rounded-full border flex items-center justify-center shrink-0"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <span
              className="rounded-full"
              style={{
                width: Math.max(3, Math.min(13, brushSize * 0.35)),
                height: Math.max(3, Math.min(13, brushSize * 0.35)),
                background: 'var(--accent)',
              }}
            />
          </span>
        )}
      </div>

      {/* Eraser Mode Switcher */}
      {tool === 'eraser' && (
        <div
          className="grid grid-cols-2 gap-1 p-0.5 rounded-xl border"
          style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
        >
          <button
            type="button"
            onClick={() => setEraserMode('precise')}
            className="py-1 rounded-lg text-[10px] font-semibold transition-all"
            style={{
              background: eraserMode === 'precise' ? 'var(--accent)' : 'transparent',
              color: eraserMode === 'precise' ? '#FFFFFF' : 'var(--text-muted)',
            }}
          >
            Precise
          </button>
          <button
            type="button"
            onClick={() => setEraserMode('stroke')}
            className="py-1 rounded-lg text-[10px] font-semibold transition-all"
            style={{
              background: eraserMode === 'stroke' ? 'var(--accent)' : 'transparent',
              color: eraserMode === 'stroke' ? '#FFFFFF' : 'var(--text-muted)',
            }}
          >
            Whole Stroke
          </button>
        </div>
      )}

      {/* Lasso Controls */}
      {tool === 'lasso' && (
        <div className="flex flex-col gap-2">
          <div
            className="grid grid-cols-3 gap-1 p-0.5 rounded-xl border"
            style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
          >
            {(
              [
                { id: 'replace', label: 'New', icon: <SquareDashed size={11} /> },
                { id: 'add', label: 'Add', icon: <Plus size={11} /> },
                { id: 'subtract', label: 'Sub', icon: <Minus size={11} /> },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setLassoMode(m.id)}
                className="py-1 rounded-lg text-[10px] font-semibold flex items-center justify-center gap-0.5 transition-all"
                style={{
                  background: lassoMode === m.id ? 'var(--accent)' : 'transparent',
                  color: lassoMode === m.id ? '#FFFFFF' : 'var(--text-muted)',
                }}
              >
                {m.icon}
                <span>{m.label}</span>
              </button>
            ))}
          </div>

          {selectionRegion.length > 0 && (
            <div className="grid grid-cols-3 gap-1">
              <button
                type="button"
                onClick={fillSelection}
                className="py-1 rounded-lg text-[10px] font-semibold flex items-center justify-center gap-1"
                style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
              >
                <PaintBucket size={11} />
                <span>Fill</span>
              </button>
              <button
                type="button"
                onClick={eraseSelection}
                className="py-1 rounded-lg text-[10px] font-semibold flex items-center justify-center gap-1 border"
                style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
              >
                <Eraser size={11} />
                <span>Erase</span>
              </button>
              <button
                type="button"
                onClick={clearSelection}
                className="py-1 rounded-lg text-[10px] font-semibold flex items-center justify-center gap-1 border"
                style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                title="Deselect (Ctrl+D)"
              >
                <X size={11} />
                <span>Clear</span>
              </button>
            </div>
          )}

          <p className="text-[10px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            Hold <b>Shift</b> to add • <b>Ctrl + Drag</b> to move pixels • <b>Backspace</b> to erase • <b>Ctrl+D</b> to deselect.
          </p>
        </div>
      )}

      {/* CSP Liquify Controls (Push / Expand / Pinch + Size + Strength) */}
      {tool === 'liquify' && (
        <div className="flex flex-col gap-2">
          <div
            className="grid grid-cols-3 gap-1 p-0.5 rounded-xl border"
            style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
          >
            {(
              [
                { id: 'push', label: 'Push' },
                { id: 'expand', label: 'Expand' },
                { id: 'pinch', label: 'Pinch' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setLiquifyMode(m.id)}
                className="py-1 rounded-lg text-[10px] font-semibold transition-all"
                style={{
                  background: liquifyMode === m.id ? 'var(--accent)' : 'transparent',
                  color: liquifyMode === m.id ? '#FFFFFF' : 'var(--text-muted)',
                }}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-0.5">
            <div className="flex justify-between text-[10px]">
              <span style={{ color: 'var(--text-muted)' }}>Liquify Size</span>
              <span className="font-mono font-semibold">{liquifySize}px</span>
            </div>
            <input
              type="range"
              min={12}
              max={160}
              value={liquifySize}
              onChange={(e) => setLiquifySize(Number(e.target.value))}
              className="w-full accent-[var(--accent)] h-1.5 cursor-pointer"
            />
          </div>

          <div className="flex flex-col gap-0.5">
            <div className="flex justify-between text-[10px]">
              <span style={{ color: 'var(--text-muted)' }}>Strength</span>
              <span className="font-mono font-semibold">{Math.round(liquifyStrength * 100)}%</span>
            </div>
            <input
              type="range"
              min={10}
              max={100}
              value={Math.round(liquifyStrength * 100)}
              onChange={(e) => setLiquifyStrength(Number(e.target.value) / 100)}
              className="w-full accent-[var(--accent)] h-1.5 cursor-pointer"
            />
          </div>

          <div className="flex flex-col gap-0.5">
            <div className="flex justify-between text-[10px]">
              <span style={{ color: 'var(--text-muted)' }}>Opacity</span>
              <span className="font-mono font-semibold">{Math.round(liquifyOpacity * 100)}%</span>
            </div>
            <input
              type="range"
              min={10}
              max={100}
              value={Math.round(liquifyOpacity * 100)}
              onChange={(e) => setLiquifyOpacity(Number(e.target.value) / 100)}
              className="w-full accent-[var(--accent)] h-1.5 cursor-pointer"
            />
          </div>

          <p className="text-[10px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            Drag on the active sketch layer to warp pixels smoothly • <b>Ctrl+Z</b> to undo.
          </p>
        </div>
      )}

      {/* Brush / Eraser Sliders (CSP Tool Property with Dynamics & Eye-Pinning) */}
      {(isBrush || tool === 'eraser') && (
        <div className="flex flex-col gap-2">
          {/* Brush Size */}
          {(isPropVisible('brushSize') || tool === 'eraser') && (
            <div className="flex flex-col gap-0.5">
              <div className="flex justify-between items-center text-[10px]">
                <span style={{ color: 'var(--text-muted)' }}>Brush Size</span>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono font-semibold">{brushSize}px</span>
                  {renderDynamicsToggle('size', sizeDynamics)}
                </div>
              </div>
              <input
                type="range"
                min={1}
                max={300}
                value={brushSize}
                onChange={(e) => setBrushSize(Number(e.target.value))}
                className="w-full accent-[var(--accent)] h-1.5 cursor-pointer"
              />
              {openDynamics === 'size' &&
                renderDynamicsInlinePopover(sizeDynamics, setSizeDynamics)}
            </div>
          )}

          {/* Opacity (Brushes & Soft/Kneaded Eraser) */}
          {(isBrush || tool === 'eraser') && isPropVisible('opacity') && (
            <div className="flex flex-col gap-0.5">
              <div className="flex justify-between items-center text-[10px]">
                <span style={{ color: 'var(--text-muted)' }}>Opacity</span>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono font-semibold">{Math.round(brushOpacity * 100)}%</span>
                  {renderDynamicsToggle('opacity', opacityDynamics)}
                </div>
              </div>
              <input
                type="range"
                min={5}
                max={100}
                value={Math.round(brushOpacity * 100)}
                onChange={(e) => setBrushOpacity(Number(e.target.value) / 100)}
                className="w-full accent-[var(--accent)] h-1.5 cursor-pointer"
              />
              {openDynamics === 'opacity' &&
                renderDynamicsInlinePopover(opacityDynamics, setOpacityDynamics)}
            </div>
          )}

          {/* CSP Brush Density (Brushes & Eraser) */}
          {(isBrush || tool === 'eraser') && isPropVisible('density') && (
            <div className="flex flex-col gap-0.5">
              <div className="flex justify-between items-center text-[10px]">
                <span style={{ color: 'var(--text-muted)' }}>Brush Density</span>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono font-semibold">{Math.round(brushDensity * 100)}%</span>
                  {renderDynamicsToggle('density', densityDynamics)}
                </div>
              </div>
              <input
                type="range"
                min={5}
                max={100}
                value={Math.round(brushDensity * 100)}
                onChange={(e) => setBrushDensity(Number(e.target.value) / 100)}
                className="w-full accent-[var(--accent)] h-1.5 cursor-pointer"
              />
              {openDynamics === 'density' &&
                renderDynamicsInlinePopover(densityDynamics, setDensityDynamics)}
            </div>
          )}

          {/* Hardness (Soft Brush, Dense Sketch & Soft/Hard Eraser) */}
          {isPropVisible('hardness') && (tool === 'soft' || tool === 'denseSketch' || tool === 'eraser') && (
            <div className="flex flex-col gap-0.5">
              <div className="flex justify-between text-[10px]">
                <span style={{ color: 'var(--text-muted)' }}>
                  {tool === 'eraser' ? 'Softness / Hardness' : 'Hardness'}
                </span>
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
          )}

          {/* Pinned Brush Tip Thickness / Angle / Spacing */}
          {isBrush && isPropVisible('thickness') && (
            <div className="flex flex-col gap-0.5">
              <div className="flex justify-between text-[10px]">
                <span style={{ color: 'var(--text-muted)' }}>Thickness</span>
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
          )}

          {isBrush && isPropVisible('angle') && (
            <div className="flex flex-col gap-0.5">
              <div className="flex justify-between text-[10px]">
                <span style={{ color: 'var(--text-muted)' }}>Tip Angle</span>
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
          )}

          {isBrush && isPropVisible('spacing') && (
            <div className="flex flex-col gap-0.5">
              <div className="flex justify-between text-[10px]">
                <span style={{ color: 'var(--text-muted)' }}>Spacing / Gap</span>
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
          )}

          {/* World-Locked Paper / Canvas Texture Grain */}
          {isBrush && isPropVisible('texture') && (tool === 'oil' || tool === 'denseSketch') && (
            <div className="flex flex-col gap-0.5">
              <div className="flex justify-between text-[10px]">
                <span style={{ color: 'var(--text-muted)' }}>Paper Texture</span>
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
          )}

          {/* CSP Wet Color Mixing (Impasto Oil & Dense Sketch) */}
          {(tool === 'oil' || tool === 'denseSketch') && (
            <>
              {isPropVisible('paintAmount') && (
                <div className="flex flex-col gap-0.5">
                  <div className="flex justify-between text-[10px]">
                    <span style={{ color: 'var(--text-muted)' }}>Amount of Paint</span>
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
              )}

              {isPropVisible('colorStretch') && (
                <div className="flex flex-col gap-0.5">
                  <div className="flex justify-between text-[10px]">
                    <span style={{ color: 'var(--text-muted)' }}>Color Stretch</span>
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
              )}

              {isPropVisible('subColorMix') && (
                <div className="flex flex-col gap-0.5">
                  <div className="flex justify-between text-[10px]">
                    <span style={{ color: 'var(--text-muted)' }}>Sub-Color Mix</span>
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
              )}
            </>
          )}

          {/* Stabilization */}
          {isBrush && isPropVisible('stabilization') && (
            <div className="flex flex-col gap-0.5">
              <div className="flex justify-between text-[10px]">
                <span style={{ color: 'var(--text-muted)' }}>Stabilization</span>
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
          )}

          {/* Pinned Start / End Taper */}
          {isBrush && isPropVisible('taper') && (
            <div className="grid grid-cols-2 gap-2">
              <div className="flex flex-col gap-0.5">
                <div className="flex justify-between text-[10px]">
                  <span style={{ color: 'var(--text-muted)' }}>Start Taper</span>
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
              <div className="flex flex-col gap-0.5">
                <div className="flex justify-between text-[10px]">
                  <span style={{ color: 'var(--text-muted)' }}>End Taper</span>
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
          )}

          {/* Collapsible CSP Pen Pressure Curve */}
          {isBrush && (
            <div className="pt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
              <button
                type="button"
                onClick={() => setShowPressureCurve((v) => !v)}
                className="w-full flex items-center justify-between py-1 text-[10px] font-semibold hover:opacity-80"
                style={{ color: 'var(--text-main)' }}
              >
                <span>Pen Pressure Curve</span>
                {showPressureCurve ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
              </button>
              {showPressureCurve && (
                <div className="pt-1">
                  <PressureCurveEditor compact />
                </div>
              )}
            </div>
          )}

          {/* Save as Custom Sparkie Preset */}
          {isBrush && (
            <div className="pt-1.5 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
              {savingPreset ? (
                <div className="flex items-center gap-1">
                  <input
                    type="text"
                    autoFocus
                    value={presetDraft}
                    onChange={(e) => setPresetDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitPreset();
                      if (e.key === 'Escape') setSavingPreset(false);
                    }}
                    placeholder="Preset name..."
                    className="flex-1 min-w-0 px-2 py-1 rounded-lg border text-[10px] outline-none"
                    style={{
                      background: 'var(--bg-canvas)',
                      borderColor: 'var(--accent)',
                      color: 'var(--text-main)',
                    }}
                  />
                  <button
                    type="button"
                    onClick={commitPreset}
                    className="px-2 py-1 rounded-lg text-[10px] font-semibold text-white shrink-0"
                    style={{ background: 'var(--accent)' }}
                  >
                    Save
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSavingPreset(true)}
                    className="flex-1 py-1.5 rounded-xl border text-[10px] font-semibold flex items-center justify-center gap-1 hover:opacity-85 transition-opacity"
                    style={{
                      background: 'var(--accent-soft)',
                      borderColor: 'transparent',
                      color: 'var(--accent)',
                    }}
                  >
                    <BookmarkPlus size={11} />
                    <span>Save Preset</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailModalOpen(true)}
                    className="w-7 h-7 rounded-xl border flex items-center justify-center shrink-0 hover:opacity-85 transition-all"
                    style={{
                      background: 'var(--bg-canvas)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--accent)',
                    }}
                    title="Sub Tool Detail (CSP Wrench — All Parameters & Eye Pinning)"
                  >
                    <Wrench size={12} />
                  </button>
                </div>
              )}
            </div>
          )}

          {tool === 'eraser' && (
            <button
              type="button"
              onClick={clearStrokes}
              className="mt-1 py-1.5 rounded-xl border text-[10px] font-semibold flex items-center justify-center gap-1 hover:text-red-500 transition-colors"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
            >
              <Trash2 size={11} />
              <span>Clear All Ink</span>
            </button>
          )}
        </div>
      )}

      {/* Helpful quick hints for non-brush tools */}
      {!isBrush && tool !== 'eraser' && tool !== 'lasso' && tool !== 'liquify' && (
        <p className="text-[10px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          {tool === 'select' &&
            'Drag edges of any card to move • Drag empty space to marquee-select • Ctrl+V to paste images.'}
          {tool === 'hand' && 'Drag anywhere to pan the infinite canvas • Scroll to zoom.'}
          {tool === 'note' && 'Click anywhere on the canvas to drop a pastel sticky note.'}
          {tool === 'text' && 'Click anywhere on the canvas to place frameless floating text.'}
          {tool === 'palette' && 'Click anywhere to drop a Pantone-style color palette card.'}
        </p>
      )}
      <SubToolDetailModal
        open={detailModalOpen}
        onClose={() => setDetailModalOpen(false)}
        toolLabel={activePreset ? activePreset.name : getToolDisplayName(tool)}
      />
    </div>
  );
};
