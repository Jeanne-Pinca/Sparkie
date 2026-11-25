import React, { useEffect, useRef, useState } from 'react';
import {
  CircleDot,
  Eraser,
  Hand,
  Highlighter,
  ImagePlus,
  Lasso,
  MoreHorizontal,
  MousePointer2,
  Palette,
  PenTool,
  Pencil,
  Pipette,
  StickyNote,
  Trash2,
  Type,
} from 'lucide-react';
import { useCanvasStore } from '../store/useCanvasStore';
import { ColorPickerPopover } from './ColorPickerPopover';
import type { BrushType, ToolType } from '../types/canvas';

type ColorPopoverTarget =
  | { kind: 'preset'; index: number }
  | { kind: 'slot'; slot: 'primary' | 'secondary' }
  | null;

const BRUSH_IDS: ToolType[] = ['fountain', 'highlighter', 'dotted', 'pencil', 'soft'];

export const Toolbar: React.FC = () => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const tool = useCanvasStore((s) => s.tool);
  const brushColor = useCanvasStore((s) => s.brushColor);
  const brushSize = useCanvasStore((s) => s.brushSize);
  const brushOpacity = useCanvasStore((s) => s.brushOpacity);
  const brushHardness = useCanvasStore((s) => s.brushHardness);
  const presetColors = useCanvasStore((s) => s.presetColors);
  const primaryColor = useCanvasStore((s) => s.primaryColor);
  const secondaryColor = useCanvasStore((s) => s.secondaryColor);
  const activeColorSlot = useCanvasStore((s) => s.activeColorSlot);
  const isTransparentColor = useCanvasStore((s) => s.isTransparentColor);
  const eraserMode = useCanvasStore((s) => s.eraserMode);
  const viewport = useCanvasStore((s) => s.viewport);

  const setTool = useCanvasStore((s) => s.setTool);
  const setBrushColor = useCanvasStore((s) => s.setBrushColor);
  const setBrushSize = useCanvasStore((s) => s.setBrushSize);
  const setBrushOpacity = useCanvasStore((s) => s.setBrushOpacity);
  const setBrushHardness = useCanvasStore((s) => s.setBrushHardness);
  const setPresetColor = useCanvasStore((s) => s.setPresetColor);
  const selectColorSlot = useCanvasStore((s) => s.selectColorSlot);
  const swapColorSlots = useCanvasStore((s) => s.swapColorSlots);
  const toggleTransparentColor = useCanvasStore((s) => s.toggleTransparentColor);
  const setEraserMode = useCanvasStore((s) => s.setEraserMode);
  const addImage = useCanvasStore((s) => s.addImage);
  const clearStrokes = useCanvasStore((s) => s.clearStrokes);
  const startEyedropper = useCanvasStore((s) => s.startEyedropper);
  const showToast = useCanvasStore((s) => s.showToast);

  const [openBrushPopover, setOpenBrushPopover] = useState<BrushType | 'eraser' | null>(null);
  const [colorPopover, setColorPopover] = useState<ColorPopoverTarget>(null);

  // CSP shortcuts: C = Transparent color (pen eraser), X = Flip between primary/secondary ovals
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const key = e.key.toLowerCase();
      if (key === 'c') {
        e.preventDefault();
        toggleTransparentColor();
      } else if (key === 'x') {
        e.preventDefault();
        swapColorSlots();
      } else if (key === 'escape') {
        setOpenBrushPopover(null);
        setColorPopover(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggleTransparentColor, swapColorSlots]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;

    const wx = (window.innerWidth / 2 - viewport.x) / viewport.zoom;
    const wy = (window.innerHeight / 2 - viewport.y) / viewport.zoom;

    files.forEach((file, idx) => {
      const reader = new FileReader();
      reader.onload = () => {
        const src = reader.result as string;
        const img = new Image();
        img.onload = () => {
          const scale = Math.min(1, 320 / Math.max(img.width, img.height));
          const w = Math.max(140, Math.round(img.width * scale));
          const h = Math.max(110, Math.round(img.height * scale));
          addImage(src, file.name, wx - w / 2 + idx * 28, wy - h / 2 + idx * 28, w, h + 28);
        };
        img.src = src;
      };
      reader.readAsDataURL(file);
    });

    e.target.value = '';
  };

  const handleToolClick = (id: ToolType) => {
    setColorPopover(null);
    if (BRUSH_IDS.includes(id) || id === 'eraser') {
      if (tool === id) {
        // Clicking an already-selected pen/eraser toggles its Size & Opacity popover!
        setOpenBrushPopover((prev) => (prev === id ? null : (id as BrushType | 'eraser')));
      } else {
        setTool(id);
        setOpenBrushPopover(null);
      }
    } else {
      setTool(id);
      setOpenBrushPopover(null);
    }
  };

  const ensureDrawingTool = () => {
    if (tool === 'select' || tool === 'hand' || tool === 'eraser') {
      setTool('fountain');
    }
  };

  const activePopoverColor =
    colorPopover?.kind === 'preset'
      ? presetColors[colorPopover.index]
      : colorPopover?.kind === 'slot'
        ? colorPopover.slot === 'primary'
          ? primaryColor
          : secondaryColor
        : brushColor;

  const ToolBtn: React.FC<{
    id: ToolType;
    label: string;
    icon: React.ReactNode;
    hint?: string;
  }> = ({ id, label, icon, hint }) => {
    const active = tool === id;
    return (
      <button
        type="button"
        onClick={() => handleToolClick(id)}
        className="px-2.5 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-all"
        style={{
          background: active ? 'var(--accent-soft)' : 'transparent',
          color: active ? 'var(--accent)' : 'var(--text-main)',
          boxShadow: active ? 'inset 0 0 0 1px var(--accent)' : 'none',
        }}
        title={hint ?? label}
      >
        {icon}
        <span className="hidden xl:inline">{label}</span>
      </button>
    );
  };

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 flex flex-col items-center gap-2">
      {/* Pen Size & Opacity / Eraser Mode Popover */}
      {openBrushPopover && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="glass-panel rounded-2xl p-3.5 w-60 flex flex-col gap-3 shadow-2xl"
          style={{ background: 'var(--bg-surface)' }}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold capitalize">
              {openBrushPopover === 'fountain'
                ? 'Ballpoint Pen'
                : openBrushPopover === 'soft'
                  ? 'Soft Brush'
                  : openBrushPopover === 'eraser'
                    ? 'Eraser Settings'
                    : `${openBrushPopover} Settings`}
            </span>
            <button
              type="button"
              onClick={() => setOpenBrushPopover(null)}
              className="text-[11px] hover:opacity-75"
              style={{ color: 'var(--text-muted)' }}
            >
              Done
            </button>
          </div>

          {openBrushPopover === 'eraser' && (
            <div
              className="grid grid-cols-2 gap-1 p-1 rounded-xl border"
              style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
            >
              <button
                type="button"
                onClick={() => setEraserMode('precise')}
                className="py-1.5 rounded-lg text-[11px] font-semibold transition-all"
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
                className="py-1.5 rounded-lg text-[11px] font-semibold transition-all"
                style={{
                  background: eraserMode === 'stroke' ? 'var(--accent)' : 'transparent',
                  color: eraserMode === 'stroke' ? '#FFFFFF' : 'var(--text-muted)',
                }}
              >
                Whole Stroke
              </button>
            </div>
          )}

          <div className="flex flex-col gap-1">
            <div className="flex justify-between text-[11px]">
              <span style={{ color: 'var(--text-muted)' }}>Size</span>
              <span className="font-mono font-semibold">{brushSize}px</span>
            </div>
            <input
              type="range"
              min={1}
              max={40}
              value={brushSize}
              onChange={(e) => setBrushSize(Number(e.target.value))}
              className="w-full accent-[var(--accent)]"
            />
          </div>

          {openBrushPopover !== 'eraser' && (
            <div className="flex flex-col gap-1">
              <div className="flex justify-between text-[11px]">
                <span style={{ color: 'var(--text-muted)' }}>Opacity</span>
                <span className="font-mono font-semibold">{Math.round(brushOpacity * 100)}%</span>
              </div>
              <input
                type="range"
                min={10}
                max={100}
                value={Math.round(brushOpacity * 100)}
                onChange={(e) => setBrushOpacity(Number(e.target.value) / 100)}
                className="w-full accent-[var(--accent)]"
              />
            </div>
          )}

          {openBrushPopover === 'soft' && (
            <div className="flex flex-col gap-1">
              <div className="flex justify-between text-[11px]">
                <span style={{ color: 'var(--text-muted)' }}>Hardness</span>
                <span className="font-mono font-semibold">{Math.round(brushHardness * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(brushHardness * 100)}
                onChange={(e) => setBrushHardness(Number(e.target.value) / 100)}
                className="w-full accent-[var(--accent)]"
              />
            </div>
          )}
        </div>
      )}

      {/* HSV Color Picker Square Popover (for right-clicked preset circles or active CSP ovals) */}
      {colorPopover && (
        <ColorPickerPopover
          color={activePopoverColor}
          title={
            colorPopover.kind === 'preset'
              ? `Preset Color ${colorPopover.index + 1}`
              : colorPopover.slot === 'primary'
                ? 'Primary Color (X to flip)'
                : 'Secondary Color (X to flip)'
          }
          onChange={(hex) => {
            if (colorPopover.kind === 'preset') {
              setPresetColor(colorPopover.index, hex);
              setBrushColor(hex);
            } else {
              selectColorSlot(colorPopover.slot);
              setBrushColor(hex);
            }
          }}
          onClose={() => setColorPopover(null)}
        />
      )}

      {/* Main Floating Toolbar Dock */}
      <div className="glass-panel rounded-2xl px-2.5 py-2 flex items-center gap-1 max-w-[96vw] overflow-x-auto">
        <ToolBtn id="select" label="Select" icon={<MousePointer2 size={14} />} />
        <ToolBtn id="hand" label="Pan" icon={<Hand size={14} />} />
        <ToolBtn
          id="lasso"
          label="Lasso"
          icon={<Lasso size={14} />}
          hint="Lasso Selection (Fill, Backspace to Erase, Ctrl+D to Deselect)"
        />

        <div className="w-px h-5 mx-1 shrink-0" style={{ background: 'var(--border-subtle)' }} />

        {/* Insert Cards */}
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="px-2.5 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 hover:opacity-80"
          style={{ color: 'var(--text-main)' }}
          title="Place Image (or Drag & Drop / Ctrl+V)"
        >
          <ImagePlus size={14} />
          <span className="hidden xl:inline">Image</span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={handleImageUpload}
          className="hidden"
        />

        <ToolBtn id="text" label="Text" icon={<Type size={14} />} hint="Add floating text anywhere on canvas" />
        <ToolBtn id="note" label="Note" icon={<StickyNote size={14} />} hint="Add sticky note card" />
        <ToolBtn id="palette" label="Palette" icon={<Palette size={14} />} />

        <div className="w-px h-5 mx-1 shrink-0" style={{ background: 'var(--border-subtle)' }} />

        {/* Expressive Pen Brushes (click again while selected for Size & Opacity!) */}
        <ToolBtn
          id="fountain"
          label="Ballpoint"
          icon={<PenTool size={14} />}
          hint="Ballpoint Pen (click again for Size & Opacity)"
        />
        <ToolBtn
          id="highlighter"
          label="Highlight"
          icon={<Highlighter size={14} />}
          hint="Chisel Highlighter (click again for Size & Opacity)"
        />
        <ToolBtn
          id="dotted"
          label="Dotted"
          icon={<MoreHorizontal size={14} />}
          hint="Journal Dotted Line (click again for Size & Opacity)"
        />
        <ToolBtn
          id="pencil"
          label="Pencil"
          icon={<Pencil size={14} />}
          hint="Soft Graphite Pencil (click again for Size & Opacity)"
        />
        <ToolBtn
          id="soft"
          label="Soft"
          icon={<CircleDot size={14} />}
          hint="Soft Brush (low-hardness feathered pen — click again for Size & Opacity)"
        />
        <ToolBtn
          id="eraser"
          label="Eraser"
          icon={<Eraser size={14} />}
          hint={`Eraser: ${eraserMode === 'precise' ? 'Precise' : 'Whole Stroke'} (click again to switch mode)`}
        />

        <div className="w-px h-5 mx-1 shrink-0" style={{ background: 'var(--border-subtle)' }} />

        {/* Color Palette Menu: Eyedropper + Preset Circles + CSP Flip Ovals + Transparent (C) */}
        <div className="flex items-center gap-1.5 px-1 shrink-0">
          <button
            type="button"
            onClick={() => startEyedropper({ type: 'brush' })}
            className="p-1.5 rounded-lg hover:opacity-80"
            style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
            title="Screen Eyedropper"
          >
            <Pipette size={13} />
          </button>

          {/* User Preset Circles (Left-click = pick, Right-click = customize!) */}
          <div className="flex items-center gap-1">
            {presetColors.map((hex, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setBrushColor(hex);
                  ensureDrawingTool();
                  setColorPopover(null);
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setOpenBrushPopover(null);
                  setColorPopover({ kind: 'preset', index: idx });
                }}
                className="w-4 h-4 rounded-full transition-transform hover:scale-115"
                style={{
                  background: hex,
                  outline:
                    !isTransparentColor && brushColor.toUpperCase() === hex.toUpperCase()
                      ? '2px solid var(--accent)'
                      : '1px solid rgba(0,0,0,0.18)',
                  outlineOffset: '1px',
                }}
                title={`${hex} (Right-click to edit preset)`}
              />
            ))}
          </div>

          <div className="w-px h-4 mx-0.5 shrink-0" style={{ background: 'var(--border-subtle)' }} />

          {/* 2 CSP-Style Flip Ovals (Primary & Secondary) */}
          <button
            type="button"
            onClick={() => {
              ensureDrawingTool();
              if (!isTransparentColor && activeColorSlot === 'primary') {
                setOpenBrushPopover(null);
                setColorPopover((prev) =>
                  prev?.kind === 'slot' && prev.slot === 'primary'
                    ? null
                    : { kind: 'slot', slot: 'primary' }
                );
              } else {
                selectColorSlot('primary');
                setColorPopover(null);
              }
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              setOpenBrushPopover(null);
              setColorPopover({ kind: 'slot', slot: 'primary' });
            }}
            className="w-8 h-4 rounded-full transition-transform hover:scale-105"
            style={{
              background: primaryColor,
              outline:
                !isTransparentColor && activeColorSlot === 'primary'
                  ? '2px solid var(--accent)'
                  : '1px solid rgba(0,0,0,0.2)',
              outlineOffset: '1.5px',
            }}
            title={`Primary ${primaryColor} (Click active oval for color picker • X to flip)`}
          />

          <button
            type="button"
            onClick={() => {
              ensureDrawingTool();
              if (!isTransparentColor && activeColorSlot === 'secondary') {
                setOpenBrushPopover(null);
                setColorPopover((prev) =>
                  prev?.kind === 'slot' && prev.slot === 'secondary'
                    ? null
                    : { kind: 'slot', slot: 'secondary' }
                );
              } else {
                selectColorSlot('secondary');
                setColorPopover(null);
              }
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              setOpenBrushPopover(null);
              setColorPopover({ kind: 'slot', slot: 'secondary' });
            }}
            className="w-8 h-4 rounded-full transition-transform hover:scale-105"
            style={{
              background: secondaryColor,
              outline:
                !isTransparentColor && activeColorSlot === 'secondary'
                  ? '2px solid var(--accent)'
                  : '1px solid rgba(0,0,0,0.2)',
              outlineOffset: '1.5px',
            }}
            title={`Secondary ${secondaryColor} (Click active oval for color picker • X to flip)`}
          />

          {/* CSP Transparent Color Pill (C key = pen acts as eraser!) */}
          <button
            type="button"
            onClick={toggleTransparentColor}
            className="w-6 h-4 rounded-full transition-transform hover:scale-105"
            style={{
              backgroundImage:
                'linear-gradient(45deg, #ccc 25%, transparent 25%), linear-gradient(-45deg, #ccc 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #ccc 75%), linear-gradient(-45deg, transparent 75%, #ccc 75%)',
              backgroundSize: '6px 6px',
              backgroundPosition: '0 0, 0 3px, 3px -3px, -3px 0px',
              backgroundColor: '#fff',
              outline: isTransparentColor
                ? '2px solid var(--accent)'
                : '1px solid rgba(0,0,0,0.2)',
              outlineOffset: '1.5px',
            }}
            title="Transparent Color (Press C to toggle pen-as-eraser)"
          />
        </div>

        <button
          type="button"
          onClick={() => {
            clearStrokes();
            showToast('Cleared pen sketches');
          }}
          className="p-1.5 rounded-xl hover:opacity-75 shrink-0"
          style={{ color: 'var(--text-muted)' }}
          title="Clear all pen strokes"
        >
          <Trash2 size={14} />
        </button>
      </div>
    </div>
  );
};
