import React, { useEffect, useRef } from 'react';
import {
  CircleDot,
  Eraser,
  Feather,
  Frame,
  Hand,
  Highlighter,
  ImagePlus,
  Lasso,
  MoreHorizontal,
  MousePointer2,
  PaintBucket,
  Paintbrush,
  Palette,
  PenTool,
  Pencil,
  Pipette,
  Scaling,
  Scissors,
  Sparkles,
  StickyNote,
  Type,
  Waves,
  X,
} from 'lucide-react';
import { useCanvasStore } from '../../store/useCanvasStore';
import type { ToolType } from '../../types/canvas';

interface ToolDef {
  id: ToolType;
  label: string;
  icon: React.ReactNode;
  hint: string;
}

const NAV_TOOLS: ToolDef[] = [
  { id: 'select', label: 'Select', icon: <MousePointer2 size={14} />, hint: 'Select & Move Cards (V)' },
  { id: 'hand', label: 'Pan', icon: <Hand size={14} />, hint: 'Pan Canvas (Space + Drag)' },
  { id: 'lasso', label: 'Lasso', icon: <Lasso size={14} />, hint: 'CSP Lasso Selection (Shift=Add, Ctrl+Drag=Move)' },
  { id: 'transform', label: 'Transform', icon: <Scaling size={14} />, hint: 'Free Transform Layer or Selection (Ctrl+T)' },
  { id: 'cutout', label: 'Cutout', icon: <Scissors size={14} />, hint: 'On-Canvas Image Cutout & Magic BG Remover (Zoom in & trace any image!)' },
];

const DRAW_TOOLS: ToolDef[] = [
  { id: 'fountain', label: 'Ballpoint', icon: <PenTool size={14} />, hint: 'Ballpoint Pen' },
  { id: 'pencil', label: 'Pencil', icon: <Pencil size={14} />, hint: 'Graphite Pencil' },
  {
    id: 'denseSketch',
    label: 'Dense',
    icon: <Feather size={14} />,
    hint: 'Dense Sketch (Organic paper tooth, tapered ends & soft mixing)',
  },
  { id: 'soft', label: 'Soft', icon: <CircleDot size={14} />, hint: 'Soft Brush (Pressure Opacity & Hardness)' },
  {
    id: 'oil',
    label: 'Impasto',
    icon: <Paintbrush size={14} />,
    hint: 'Impasto Oil (Canvas tooth, directional bristles, wet & sub-color mixing)',
  },
  { id: 'highlighter', label: 'Highlight', icon: <Highlighter size={14} />, hint: 'Highlighter' },
  { id: 'dotted', label: 'Dotted', icon: <MoreHorizontal size={14} />, hint: 'Dotted Pen' },
  {
    id: 'bucket',
    label: 'Fill',
    icon: <PaintBucket size={14} />,
    hint: 'CSP Paint Bucket (Flood Fill with Refer Other Layers)',
  },
  {
    id: 'liquify',
    label: 'Liquify',
    icon: <Waves size={14} />,
    hint: 'CSP Liquify (Push, Expand, Pinch pixels on active sketch layer)',
  },
  { id: 'eraser', label: 'Eraser', icon: <Eraser size={14} />, hint: 'Eraser (Precise / Whole Stroke)' },
];

const BOARD_TOOLS: ToolDef[] = [
  { id: 'frame', label: 'Frame', icon: <Frame size={14} />, hint: 'Figma-Style Artboard Frame (Thumbnails & Export)' },
  { id: 'text', label: 'Text', icon: <Type size={14} />, hint: 'Floating Text' },
  { id: 'note', label: 'Note', icon: <StickyNote size={14} />, hint: 'Sticky Note' },
  { id: 'palette', label: 'Palette', icon: <Palette size={14} />, hint: 'Color Palette Card' },
];

export const ToolboxPanel: React.FC = () => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const tool = useCanvasStore((s) => s.tool);
  const viewport = useCanvasStore((s) => s.viewport);
  const savedBrushPresets = useCanvasStore((s) => s.savedBrushPresets);
  const activeBrushPresetId = useCanvasStore((s) => s.activeBrushPresetId);

  const setTool = useCanvasStore((s) => s.setTool);
  const addImage = useCanvasStore((s) => s.addImage);
  const applyBrushPreset = useCanvasStore((s) => s.applyBrushPreset);
  const deleteBrushPreset = useCanvasStore((s) => s.deleteBrushPreset);
  const startEyedropper = useCanvasStore((s) => s.startEyedropper);
  const toggleTransparentColor = useCanvasStore((s) => s.toggleTransparentColor);
  const swapColorSlots = useCanvasStore((s) => s.swapColorSlots);

  // CSP global shortcuts: C = Transparent color (pen eraser), X = Flip primary/secondary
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

  const renderGroup = (label: string, list: ToolDef[]) => (
    <div className="flex flex-col gap-1">
      <span
        className="text-[9px] font-bold uppercase tracking-wider px-0.5"
        style={{ color: 'var(--text-muted)' }}
      >
        {label}
      </span>
      <div className="grid grid-cols-3 gap-1">
        {list.map((t) => {
          const active = tool === t.id && !activeBrushPresetId;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTool(t.id)}
              className="flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl text-[10px] font-medium transition-all"
              style={{
                background: active ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                color: active ? 'var(--accent)' : 'var(--text-main)',
                boxShadow: active ? 'inset 0 0 0 1.5px var(--accent)' : 'none',
              }}
              title={t.hint}
            >
              {t.icon}
              <span className="truncate max-w-full leading-tight">{t.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="flex flex-col gap-2.5 select-none">
      {renderGroup('Select & Nav', NAV_TOOLS)}
      {renderGroup('Brushes', DRAW_TOOLS)}

      {/* Saved Custom Sparkie Brush Presets */}
      {savedBrushPresets.length > 0 && (
        <div className="flex flex-col gap-1">
          <span
            className="text-[9px] font-bold uppercase tracking-wider px-0.5"
            style={{ color: 'var(--text-muted)' }}
          >
            My Presets
          </span>
          <div className="flex flex-col gap-1">
            {savedBrushPresets.map((p) => {
              const active = activeBrushPresetId === p.id;
              return (
                <div
                  key={p.id}
                  onClick={() => applyBrushPreset(p.id)}
                  className="group flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-xl cursor-pointer transition-all"
                  style={{
                    background: active ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                    color: active ? 'var(--accent)' : 'var(--text-main)',
                    boxShadow: active ? 'inset 0 0 0 1.5px var(--accent)' : 'none',
                  }}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Sparkles size={11} className="shrink-0" style={{ color: 'var(--accent)' }} />
                    <span className="text-[11px] font-semibold truncate">{p.name}</span>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteBrushPreset(p.id);
                    }}
                    className="p-0.5 rounded opacity-0 group-hover:opacity-75 hover:!opacity-100 hover:text-red-500 shrink-0"
                    title="Delete preset"
                  >
                    <X size={11} />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {renderGroup('Board Items', BOARD_TOOLS)}

      {/* Quick Actions: Add Image & Screen Eyedropper */}
      <div className="grid grid-cols-2 gap-1 pt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-xl text-[10px] font-semibold border hover:opacity-85 transition-opacity"
          style={{
            background: 'var(--bg-canvas)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-main)',
          }}
          title="Import Reference Image"
        >
          <ImagePlus size={12} style={{ color: 'var(--accent)' }} />
          <span>Image</span>
        </button>

        <button
          type="button"
          onClick={() => startEyedropper({ type: 'brush' })}
          className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-xl text-[10px] font-semibold border hover:opacity-85 transition-opacity"
          style={{
            background: 'var(--bg-canvas)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-main)',
          }}
          title="Screen Eyedropper (or hold Alt)"
        >
          <Pipette size={12} style={{ color: 'var(--accent)' }} />
          <span>Pick</span>
        </button>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleImageUpload}
        className="hidden"
      />
    </div>
  );
};
