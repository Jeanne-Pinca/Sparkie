import React, { useState } from 'react';
import {
  Activity,
  BookmarkPlus,
  ChevronDown,
  ChevronRight,
  Eraser,
  Frame,
  Minus,
  PaintBucket,
  Plus,
  SquareDashed,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { BUILT_IN_FRAME_PRESETS, useCanvasStore } from '../../store/useCanvasStore';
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
    case 'transform':
      return 'Free Transform';
    case 'cutout':
      return 'Image Cutout';
    case 'bucket':
      return 'Paint Bucket';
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
    case 'frame':
      return 'Artboard Frame';
    default:
      return tool;
  }
}

export const ToolPropertyPanel: React.FC = () => {
  const [savingPreset, setSavingPreset] = useState(false);
  const [presetDraft, setPresetDraft] = useState('');
  const [frameNameDraft, setFrameNameDraft] = useState('');
  const [frameWidthDraft, setFrameWidthDraft] = useState('640');
  const [frameHeightDraft, setFrameHeightDraft] = useState('360');
  const [showPressureCurve, setShowPressureCurve] = useState(false);
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [openDynamics, setOpenDynamics] = useState<
    'size' | 'opacity' | 'density' | 'paintAmount' | null
  >(null);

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
  const paintAmountDynamics = useCanvasStore((s) => s.paintAmountDynamics);
  const visibleToolProps = useCanvasStore((s) => s.visibleToolProps);
  const customFramePresets = useCanvasStore((s) => s.customFramePresets);
  const activeFramePresetId = useCanvasStore((s) => s.activeFramePresetId);
  const viewport = useCanvasStore((s) => s.viewport);
  const stabilization = useCanvasStore((s) => s.stabilization);
  const eraserMode = useCanvasStore((s) => s.eraserMode);
  const lassoMode = useCanvasStore((s) => s.lassoMode);
  const liquifyMode = useCanvasStore((s) => s.liquifyMode);
  const liquifySize = useCanvasStore((s) => s.liquifySize);
  const liquifyStrength = useCanvasStore((s) => s.liquifyStrength);
  const liquifyOpacity = useCanvasStore((s) => s.liquifyOpacity);
  const liquifyUsePressure = useCanvasStore((s) => s.liquifyUsePressure);
  const liquifyPressureCurve = useCanvasStore((s) => s.liquifyPressureCurve);
  const dottedShape = useCanvasStore((s) => s.dottedShape);
  const dottedLength = useCanvasStore((s) => s.dottedLength);
  const dottedSpacing = useCanvasStore((s) => s.dottedSpacing);
  const dottedScatter = useCanvasStore((s) => s.dottedScatter);
  const dottedSizeJitter = useCanvasStore((s) => s.dottedSizeJitter);
  const dottedOpacityJitter = useCanvasStore((s) => s.dottedOpacityJitter);
  const bucketTolerance = useCanvasStore((s) => s.bucketTolerance);
  const bucketReferOtherLayers = useCanvasStore((s) => s.bucketReferOtherLayers);
  const bucketExpand = useCanvasStore((s) => s.bucketExpand);
  const cutoutMode = useCanvasStore((s) => s.cutoutMode);
  const cutoutFeather = useCanvasStore((s) => s.cutoutFeather);
  const cutoutTolerance = useCanvasStore((s) => s.cutoutTolerance);
  const cutoutStabilization = useCanvasStore((s) => s.cutoutStabilization);
  const cutoutSmoothness = useCanvasStore((s) => s.cutoutSmoothness);
  const cutoutStickerBorder = useCanvasStore((s) => s.cutoutStickerBorder);
  const symmetryAxis = useCanvasStore((s) => s.symmetryAxis);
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
  const setPaintAmountDynamics = useCanvasStore((s) => s.setPaintAmountDynamics);
  const setActiveFramePresetId = useCanvasStore((s) => s.setActiveFramePresetId);
  const saveFramePreset = useCanvasStore((s) => s.saveFramePreset);
  const deleteFramePreset = useCanvasStore((s) => s.deleteFramePreset);
  const addFrame = useCanvasStore((s) => s.addFrame);
  const setStabilization = useCanvasStore((s) => s.setStabilization);
  const setEraserMode = useCanvasStore((s) => s.setEraserMode);
  const setLassoMode = useCanvasStore((s) => s.setLassoMode);
  const setLiquifyMode = useCanvasStore((s) => s.setLiquifyMode);
  const setLiquifySize = useCanvasStore((s) => s.setLiquifySize);
  const setLiquifyStrength = useCanvasStore((s) => s.setLiquifyStrength);
  const setLiquifyOpacity = useCanvasStore((s) => s.setLiquifyOpacity);
  const toggleLiquifyUsePressure = useCanvasStore((s) => s.toggleLiquifyUsePressure);
  const setLiquifyPressureCurve = useCanvasStore((s) => s.setLiquifyPressureCurve);
  const setDottedShape = useCanvasStore((s) => s.setDottedShape);
  const setDottedLength = useCanvasStore((s) => s.setDottedLength);
  const setDottedSpacing = useCanvasStore((s) => s.setDottedSpacing);
  const setDottedScatter = useCanvasStore((s) => s.setDottedScatter);
  const setDottedSizeJitter = useCanvasStore((s) => s.setDottedSizeJitter);
  const setDottedOpacityJitter = useCanvasStore((s) => s.setDottedOpacityJitter);
  const setBucketTolerance = useCanvasStore((s) => s.setBucketTolerance);
  const toggleBucketReferOtherLayers = useCanvasStore((s) => s.toggleBucketReferOtherLayers);
  const setBucketExpand = useCanvasStore((s) => s.setBucketExpand);
  const setCutoutMode = useCanvasStore((s) => s.setCutoutMode);
  const setCutoutFeather = useCanvasStore((s) => s.setCutoutFeather);
  const setCutoutTolerance = useCanvasStore((s) => s.setCutoutTolerance);
  const setCutoutStabilization = useCanvasStore((s) => s.setCutoutStabilization);
  const setCutoutSmoothness = useCanvasStore((s) => s.setCutoutSmoothness);
  const toggleCutoutStickerBorder = useCanvasStore((s) => s.toggleCutoutStickerBorder);
  const setSymmetryAxis = useCanvasStore((s) => s.setSymmetryAxis);
  const fillSelection = useCanvasStore((s) => s.fillSelection);
  const eraseSelection = useCanvasStore((s) => s.eraseSelection);
  const clearSelection = useCanvasStore((s) => s.clearSelection);
  const clearStrokes = useCanvasStore((s) => s.clearStrokes);
  const saveBrushPreset = useCanvasStore((s) => s.saveBrushPreset);

  const isBrush = BRUSH_TOOLS.includes(tool as BrushType);
  const activePreset = savedBrushPresets.find((p) => p.id === activeBrushPresetId);
  const isPropVisible = (id: ToolPropId) => visibleToolProps.includes(id);

  const renderDynamicsToggle = (
    key: 'size' | 'opacity' | 'density' | 'paintAmount',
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

      {/* Dedicated On-Canvas Image Cutout Controls */}
      {tool === 'cutout' && (
        <div className="flex flex-col gap-2">
          <div
            className="grid grid-cols-3 gap-1 p-0.5 rounded-xl border"
            style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
          >
            {(
              [
                { id: 'freehand', label: 'Freehand' },
                { id: 'polygon', label: 'Polygon' },
                { id: 'magicBg', label: 'Magic BG' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setCutoutMode(m.id)}
                className="py-1 rounded-lg text-[10px] font-semibold transition-all"
                style={{
                  background: cutoutMode === m.id ? 'var(--accent)' : 'transparent',
                  color: cutoutMode === m.id ? '#FFFFFF' : 'var(--text-muted)',
                }}
              >
                {m.label}
              </button>
            ))}
          </div>

          {cutoutMode === 'freehand' && (
            <div className="flex flex-col gap-0.5">
              <div className="flex justify-between text-[10px]">
                <span style={{ color: 'var(--text-muted)' }}>Stabilizer (Smooth Cut)</span>
                <span className="font-mono font-semibold">{cutoutStabilization}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={cutoutStabilization}
                onChange={(e) => setCutoutStabilization(Number(e.target.value))}
                className="w-full accent-[var(--accent)] h-1.5 cursor-pointer"
              />
            </div>
          )}

          {cutoutMode !== 'magicBg' && (
            <div className="flex flex-col gap-0.5">
              <div className="flex justify-between text-[10px]">
                <span style={{ color: 'var(--text-muted)' }}>Edge Smoothness</span>
                <span className="font-mono font-semibold">{cutoutSmoothness}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={cutoutSmoothness}
                onChange={(e) => setCutoutSmoothness(Number(e.target.value))}
                className="w-full accent-[var(--accent)] h-1.5 cursor-pointer"
              />
            </div>
          )}

          <div className="flex flex-col gap-0.5">
            <div className="flex justify-between text-[10px]">
              <span style={{ color: 'var(--text-muted)' }}>Edge Feather (Softness)</span>
              <span className="font-mono font-semibold">{cutoutFeather}px</span>
            </div>
            <input
              type="range"
              min={0}
              max={8}
              step={0.5}
              value={cutoutFeather}
              onChange={(e) => setCutoutFeather(Number(e.target.value))}
              className="w-full accent-[var(--accent)] h-1.5 cursor-pointer"
            />
          </div>

          {cutoutMode === 'magicBg' && (
            <div className="flex flex-col gap-0.5">
              <div className="flex justify-between text-[10px]">
                <span style={{ color: 'var(--text-muted)' }}>BG Tolerance</span>
                <span className="font-mono font-semibold">{cutoutTolerance}%</span>
              </div>
              <input
                type="range"
                min={4}
                max={80}
                value={cutoutTolerance}
                onChange={(e) => setCutoutTolerance(Number(e.target.value))}
                className="w-full accent-[var(--accent)] h-1.5 cursor-pointer"
              />
            </div>
          )}

          <label
            className="flex items-center justify-between p-2 rounded-xl border cursor-pointer"
            style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
          >
            <div>
              <div className="text-[10px] font-bold">White Sticker Border</div>
              <div className="text-[9px]" style={{ color: 'var(--text-muted)' }}>
                Cute die-cut scrapbook outline
              </div>
            </div>
            <input
              type="checkbox"
              checked={cutoutStickerBorder}
              onChange={toggleCutoutStickerBorder}
              className="w-3.5 h-3.5 accent-[var(--accent)]"
            />
          </label>

          <p className="text-[10px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            {cutoutMode === 'freehand' &&
              'Zoom in on any image and trace right over it with pen or mouse! Release to extract.'}
            {cutoutMode === 'polygon' &&
              'Click corner by corner over any image • Click the green start dot or double-click to close.'}
            {cutoutMode === 'magicBg' &&
              'Click directly on a solid background (like black or white) in any image to remove it cleanly!'}
          </p>
        </div>
      )}

      {/* CSP Paint Bucket (Flood Fill) Controls */}
      {tool === 'bucket' && (
        <div className="flex flex-col gap-2">
          <div
            className="px-2.5 py-1.5 rounded-xl border text-[10px] leading-snug"
            style={{
              background: 'var(--accent-soft)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-main)',
            }}
          >
            <b>Note:</b> Fill works on <b>Frames &amp; enclosed sketch lineart</b> (not on reference images).
          </div>

          <label
            className="flex items-center justify-between p-2 rounded-xl border cursor-pointer"
            style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
          >
            <div>
              <div className="text-[10px] font-bold">Refer Other Layers</div>
              <div className="text-[9px]" style={{ color: 'var(--text-muted)' }}>
                Fill flat colors underneath lineart
              </div>
            </div>
            <input
              type="checkbox"
              checked={bucketReferOtherLayers}
              onChange={toggleBucketReferOtherLayers}
              className="w-3.5 h-3.5 accent-[var(--accent)]"
            />
          </label>

          <div className="flex flex-col gap-0.5">
            <div className="flex justify-between text-[10px]">
              <span style={{ color: 'var(--text-muted)' }}>Tolerance</span>
              <span className="font-mono font-semibold">{bucketTolerance}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={bucketTolerance}
              onChange={(e) => setBucketTolerance(Number(e.target.value))}
              className="w-full accent-[var(--accent)] h-1.5 cursor-pointer"
            />
          </div>

          <div className="flex flex-col gap-0.5">
            <div className="flex justify-between text-[10px]">
              <span style={{ color: 'var(--text-muted)' }}>Area Scaling (Close Halos)</span>
              <span className="font-mono font-semibold">+{bucketExpand}px</span>
            </div>
            <input
              type="range"
              min={0}
              max={2}
              step={1}
              value={bucketExpand}
              onChange={(e) => setBucketExpand(Number(e.target.value))}
              className="w-full accent-[var(--accent)] h-1.5 cursor-pointer"
            />
          </div>

          <div className="flex flex-col gap-0.5">
            <div className="flex justify-between text-[10px]">
              <span style={{ color: 'var(--text-muted)' }}>Fill Opacity</span>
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

          <p className="text-[10px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            Click inside any closed area on the canvas to flood-fill cleanly on the active sketch layer.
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
              min={5}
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

          <label
            className="flex items-center justify-between p-2 rounded-xl border cursor-pointer"
            style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
          >
            <div>
              <div className="text-[10px] font-bold">Pen Pressure Curve</div>
              <div className="text-[9px]" style={{ color: 'var(--text-muted)' }}>
                Soft touch = gentle nudge
              </div>
            </div>
            <input
              type="checkbox"
              checked={liquifyUsePressure}
              onChange={toggleLiquifyUsePressure}
              className="w-3.5 h-3.5 accent-[var(--accent)]"
            />
          </label>

          {liquifyUsePressure && (
            <div
              className="p-2 rounded-xl border"
              style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
            >
              <PressureCurveEditor
                value={liquifyPressureCurve}
                onChange={setLiquifyPressureCurve}
                compact
                hideToggles
              />
            </div>
          )}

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
                  <div className="flex justify-between items-center text-[10px]">
                    <span style={{ color: 'var(--text-muted)' }}>Amount of Paint</span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono font-semibold">{Math.round(oilPaintAmount * 100)}%</span>
                      {renderDynamicsToggle('paintAmount', paintAmountDynamics)}
                    </div>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(oilPaintAmount * 100)}
                    onChange={(e) => setOilPaintAmount(Number(e.target.value) / 100)}
                    className="w-full accent-[var(--accent)] h-1.5 cursor-pointer"
                  />
                  {openDynamics === 'paintAmount' &&
                    renderDynamicsInlinePopover(paintAmountDynamics, setPaintAmountDynamics)}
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

          {/* Symmetry Mirror Ruler Quick Switcher */}
          <div className="flex flex-col gap-1 pt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <span className="text-[9px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              Symmetry Ruler
            </span>
            <div
              className="grid grid-cols-3 gap-1 p-0.5 rounded-xl border"
              style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
            >
              {(
                [
                  { id: 'off', label: 'Off' },
                  { id: 'vertical', label: '│ Vert' },
                  { id: 'horizontal', label: '─ Horiz' },
                ] as const
              ).map((ax) => (
                <button
                  key={ax.id}
                  type="button"
                  onClick={() => setSymmetryAxis(ax.id)}
                  className="py-1 rounded-lg text-[10px] font-semibold transition-all"
                  style={{
                    background: symmetryAxis === ax.id ? 'var(--accent)' : 'transparent',
                    color: symmetryAxis === ax.id ? '#FFFFFF' : 'var(--text-muted)',
                  }}
                >
                  {ax.label}
                </button>
              ))}
            </div>
          </div>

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

          {/* Dedicated Dotted Brush Controls (Shape, Spacing, Scatter, Size & Opacity Jitter) */}
          {tool === 'dotted' && (
            <div
              className="flex flex-col gap-2 p-2 rounded-xl border"
              style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex flex-col gap-1">
                <span className="text-[9.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  Dot Shape
                </span>
                <div className="grid grid-cols-5 gap-1">
                  {(
                    [
                      { id: 'circle', label: '●', title: 'Circle' },
                      { id: 'square', label: '■', title: 'Square' },
                      { id: 'diamond', label: '◆', title: 'Diamond' },
                      { id: 'star', label: '✦', title: 'Sparkle Star' },
                      { id: 'heart', label: '♥', title: 'Heart' },
                    ] as const
                  ).map((sh) => (
                    <button
                      key={sh.id}
                      type="button"
                      onClick={() => setDottedShape(sh.id)}
                      className="py-1 rounded-lg text-xs font-bold transition-all"
                      style={{
                        background: dottedShape === sh.id ? 'var(--accent)' : 'var(--bg-surface)',
                        color: dottedShape === sh.id ? '#FFFFFF' : 'var(--text-main)',
                      }}
                      title={sh.title}
                    >
                      {sh.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-0.5">
                <div className="flex justify-between text-[10px]">
                  <span style={{ color: 'var(--text-muted)' }}>Dot Length (Dash)</span>
                  <span className="font-mono font-semibold">{Math.round(dottedLength * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={100}
                  max={400}
                  step={10}
                  value={Math.round(dottedLength * 100)}
                  onChange={(e) => setDottedLength(Number(e.target.value) / 100)}
                  className="w-full accent-[var(--accent)] h-1.5 cursor-pointer"
                />
              </div>

              <div className="flex flex-col gap-0.5">
                <div className="flex justify-between text-[10px]">
                  <span style={{ color: 'var(--text-muted)' }}>Dot Spacing</span>
                  <span className="font-mono font-semibold">{Math.round(dottedSpacing * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={100}
                  max={400}
                  step={10}
                  value={Math.round(dottedSpacing * 100)}
                  onChange={(e) => setDottedSpacing(Number(e.target.value) / 100)}
                  className="w-full accent-[var(--accent)] h-1.5 cursor-pointer"
                />
              </div>

              <div className="flex flex-col gap-0.5">
                <div className="flex justify-between text-[10px]">
                  <span style={{ color: 'var(--text-muted)' }}>Scatter</span>
                  <span className="font-mono font-semibold">{Math.round(dottedScatter * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={Math.round(dottedScatter * 100)}
                  onChange={(e) => setDottedScatter(Number(e.target.value) / 100)}
                  className="w-full accent-[var(--accent)] h-1.5 cursor-pointer"
                />
              </div>

              <div className="flex flex-col gap-0.5">
                <div className="flex justify-between text-[10px]">
                  <span style={{ color: 'var(--text-muted)' }}>Size Jitter</span>
                  <span className="font-mono font-semibold">{Math.round(dottedSizeJitter * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={Math.round(dottedSizeJitter * 100)}
                  onChange={(e) => setDottedSizeJitter(Number(e.target.value) / 100)}
                  className="w-full accent-[var(--accent)] h-1.5 cursor-pointer"
                />
              </div>

              <div className="flex flex-col gap-0.5">
                <div className="flex justify-between text-[10px]">
                  <span style={{ color: 'var(--text-muted)' }}>Opacity Jitter</span>
                  <span className="font-mono font-semibold">{Math.round(dottedOpacityJitter * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={Math.round(dottedOpacityJitter * 100)}
                  onChange={(e) => setDottedOpacityJitter(Number(e.target.value) / 100)}
                  className="w-full accent-[var(--accent)] h-1.5 cursor-pointer"
                />
              </div>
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

      {/* Figma-Style Artboard Frame Presets & Custom Preset Creator */}
      {tool === 'frame' && (
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => {
              const cx = (window.innerWidth / 2 - viewport.x) / viewport.zoom;
              const cy = (window.innerHeight / 2 - viewport.y) / viewport.zoom;
              addFrame(cx, cy);
            }}
            className="w-full py-1.5 rounded-xl text-[11px] font-bold text-white flex items-center justify-center gap-1.5 shadow-sm hover:opacity-90 transition-opacity"
            style={{ background: 'var(--accent)' }}
          >
            <Frame size={12} />
            <span>Drop Selected Frame</span>
          </button>

          <div className="flex flex-col gap-1">
            <span
              className="text-[9px] font-bold uppercase tracking-wider px-0.5"
              style={{ color: 'var(--text-muted)' }}
            >
              Frame Presets
            </span>
            <div className="flex flex-col gap-1 max-h-44 overflow-y-auto pr-0.5">
              {[...BUILT_IN_FRAME_PRESETS, ...customFramePresets].map((preset) => {
                const active = activeFramePresetId === preset.id;
                return (
                  <div
                    key={preset.id}
                    onClick={() => setActiveFramePresetId(preset.id)}
                    className="group flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-xl border cursor-pointer transition-all"
                    style={{
                      background: active ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                      borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                      color: active ? 'var(--accent)' : 'var(--text-main)',
                    }}
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold truncate">{preset.name}</div>
                      <div className="text-[9px] font-mono opacity-75">
                        {preset.width} × {preset.height}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {preset.aspectLabel && (
                        <span
                          className="text-[9px] font-bold px-1.5 py-0.5 rounded-md"
                          style={{ background: 'var(--bg-surface)', color: 'var(--text-muted)' }}
                        >
                          {preset.aspectLabel}
                        </span>
                      )}
                      {!preset.builtIn && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteFramePreset(preset.id);
                          }}
                          className="p-0.5 rounded opacity-60 hover:opacity-100 hover:text-red-500"
                          title="Delete custom frame preset"
                        >
                          <X size={11} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Save Custom Frame Preset */}
          <div
            className="p-2 rounded-xl border flex flex-col gap-1.5"
            style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
          >
            <span
              className="text-[9px] font-bold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              Add Custom Preset
            </span>
            <input
              type="text"
              value={frameNameDraft}
              onChange={(e) => setFrameNameDraft(e.target.value)}
              placeholder="e.g. YouTube Thumb, Comic Panel..."
              className="w-full px-2 py-1 rounded-lg border text-[10px] outline-none"
              style={{
                background: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-main)',
              }}
            />
            <div className="grid grid-cols-2 gap-1.5">
              <div className="flex items-center gap-1 px-1.5 py-1 rounded-lg border" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
                <span className="text-[9px] font-bold" style={{ color: 'var(--text-muted)' }}>W</span>
                <input
                  type="number"
                  min={80}
                  max={4000}
                  value={frameWidthDraft}
                  onChange={(e) => setFrameWidthDraft(e.target.value)}
                  className="w-full bg-transparent text-[10px] font-mono outline-none"
                />
              </div>
              <div className="flex items-center gap-1 px-1.5 py-1 rounded-lg border" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
                <span className="text-[9px] font-bold" style={{ color: 'var(--text-muted)' }}>H</span>
                <input
                  type="number"
                  min={80}
                  max={4000}
                  value={frameHeightDraft}
                  onChange={(e) => setFrameHeightDraft(e.target.value)}
                  className="w-full bg-transparent text-[10px] font-mono outline-none"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                const w = Number(frameWidthDraft) || 640;
                const h = Number(frameHeightDraft) || 360;
                const name = frameNameDraft.trim() || `Custom ${w}×${h}`;
                saveFramePreset(name, w, h);
                setFrameNameDraft('');
              }}
              className="w-full py-1 rounded-lg text-[10px] font-semibold flex items-center justify-center gap-1 hover:opacity-85"
              style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <Plus size={11} />
              <span>Save Frame Preset</span>
            </button>
          </div>

          <p className="text-[10px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            <b>Click</b> anywhere to drop the selected preset size • <b>Click &amp; drag</b> to draw a custom frame (hold <b>Shift</b> for square).
          </p>
        </div>
      )}

      {/* CSP Free Transform Controls */}
      {tool === 'transform' && (
        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('sparkie-transform', { detail: 'flipX' }))}
              className="py-1.5 rounded-xl border text-[10px] font-semibold hover:opacity-85"
              style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
            >
              ⇄ Flip H
            </button>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('sparkie-transform', { detail: 'flipY' }))}
              className="py-1.5 rounded-xl border text-[10px] font-semibold hover:opacity-85"
              style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
            >
              ⇅ Flip V
            </button>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('sparkie-transform', { detail: 'rotL' }))}
              className="py-1.5 rounded-xl border text-[10px] font-semibold hover:opacity-85"
              style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
            >
              ↶ -90°
            </button>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('sparkie-transform', { detail: 'rotR' }))}
              className="py-1.5 rounded-xl border text-[10px] font-semibold hover:opacity-85"
              style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
            >
              ↷ +90°
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('sparkie-transform', { detail: 'apply' }))}
              className="py-1.5 rounded-xl text-[10px] font-bold text-white hover:opacity-90"
              style={{ background: 'var(--accent)' }}
            >
              Apply (Enter)
            </button>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('sparkie-transform', { detail: 'cancel' }))}
              className="py-1.5 rounded-xl border text-[10px] font-semibold hover:opacity-85"
              style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
            >
              Cancel (Esc)
            </button>
          </div>
          <p className="text-[10px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            Drag box to move • Drag handles to scale (<b>Shift</b> locks ratio) • Drag top circle to rotate (<b>Shift</b> snaps 15°) • <b>Ctrl+T</b> anytime.
          </p>
        </div>
      )}

      {/* Helpful quick hints for non-brush tools */}
      {!isBrush &&
        tool !== 'eraser' &&
        tool !== 'lasso' &&
        tool !== 'liquify' &&
        tool !== 'frame' &&
        tool !== 'transform' &&
        tool !== 'bucket' &&
        tool !== 'cutout' && (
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
