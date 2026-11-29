import React, { useRef, useState } from 'react';
import { Download, Frame, Grid3X3, Layers, Palette, RotateCw, Trash2 } from 'lucide-react';
import { isFreshItem, useCanvasStore } from '../store/useCanvasStore';
import { renderStroke } from '../utils/strokes';
import type { FrameGuideType, FrameItem, ImageItem, NoteItem } from '../types/canvas';

const FRAME_FILLS = [
  { color: '#FFFFFF', label: 'White Paper' },
  { color: '#FAF7F2', label: 'Warm Sketchbook' },
  { color: '#1E1B20', label: 'Dark Matte' },
  { color: 'transparent', label: 'Transparent' },
];

const FRAME_GUIDES: { id: FrameGuideType; label: string }[] = [
  { id: 'none', label: 'No Guide' },
  { id: 'thirds', label: 'Rule of Thirds' },
  { id: 'center', label: 'Center Cross' },
  { id: 'golden', label: 'Golden Ratio' },
];

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    if (!src.startsWith('data:')) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export const FrameCard: React.FC<{ item: FrameItem }> = ({ item }) => {
  const viewport = useCanvasStore((s) => s.viewport);
  const tool = useCanvasStore((s) => s.tool);
  const selectedIds = useCanvasStore((s) => s.selectedIds);
  const activeLayerId = useCanvasStore((s) => s.activeLayerId);
  const layers = useCanvasStore((s) => s.layers);
  const selectItem = useCanvasStore((s) => s.selectItem);
  const toggleSelectItem = useCanvasStore((s) => s.toggleSelectItem);
  const updateItem = useCanvasStore((s) => s.updateItem);
  const deleteItem = useCanvasStore((s) => s.deleteItem);
  const addLayerToFrame = useCanvasStore((s) => s.addLayerToFrame);
  const setActiveLayer = useCanvasStore((s) => s.setActiveLayer);
  const pushHistory = useCanvasStore((s) => s.pushHistory);
  const showToast = useCanvasStore((s) => s.showToast);
  const setLoadingMessage = useCanvasStore((s) => s.setLoadingMessage);

  const [isRenaming, setIsRenaming] = useState(false);
  const [nameDraft, setNameDraft] = useState(item.title);
  const [exporting, setExporting] = useState(false);

  const dragRef = useRef<{
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);

  const resizeRef = useRef<{
    startX: number;
    startY: number;
    originW: number;
    originH: number;
    aspect: number;
  } | null>(null);

  const isSelected = selectedIds.includes(item.id);
  const isDeleting = useCanvasStore((s) => s.deletingIds.includes(item.id));
  const isSelectMode = tool === 'select';
  const locked = Boolean(item.locked);
  const frameLayers = layers.filter((l) => l.frameId === item.id);
  const isActiveFrameLayer = frameLayers.some((l) => l.id === activeLayerId);

  const frameBoxRef = useRef<HTMLDivElement>(null);
  const isFreshRef = useRef<boolean | null>(null);
  if (isFreshRef.current === null) {
    isFreshRef.current = isFreshItem(item.id);
  }

  const handleRotatePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 || locked) return;
    e.stopPropagation();
    const rect = frameBoxRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const startAngle = Math.atan2(e.clientY - cy, e.clientX - cx);
    const origRot = item.rotation ?? 0;
    let saved = false;
    const onMove = (ev: PointerEvent) => {
      const ang = Math.atan2(ev.clientY - cy, ev.clientX - cx);
      const deltaDeg = ((ang - startAngle) * 180) / Math.PI;
      if (!saved && Math.abs(deltaDeg) > 1) {
        pushHistory();
        saved = true;
      }
      let nextRot = origRot + deltaDeg;
      if (ev.shiftKey) nextRot = Math.round(nextRot / 15) * 15;
      updateItem(item.id, { rotation: Math.round(nextRot) });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Header drag (works in select mode; clicking header in any mode still selects & blurs inputs so shortcuts apply!)
  const handleHeaderPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 || isRenaming) return;
    e.stopPropagation();
    (document.activeElement as HTMLElement | null)?.blur?.();

    if (e.shiftKey) {
      toggleSelectItem(item.id);
    } else if (!isSelected) {
      selectItem(item.id);
    }

    // If this Frame already has a sketch layer, automatically make its top sketch layer active!
    const existingFrameLayers = useCanvasStore
      .getState()
      .layers.filter((l) => l.frameId === item.id || l.parentId === item.id)
      .sort((a, b) => (b.order ?? b.zIndex ?? 0) - (a.order ?? a.zIndex ?? 0));
    if (existingFrameLayers.length > 0) {
      setActiveLayer(existingFrameLayers[0].id);
    }

    if (!isSelectMode || locked) return;
    pushHistory();
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      originX: item.x,
      originY: item.y,
    };

    const onMove = (ev: PointerEvent) => {
      if (!dragRef.current) return;
      const dx = (ev.clientX - dragRef.current.startX) / viewport.zoom;
      const dy = (ev.clientY - dragRef.current.startY) / viewport.zoom;
      updateItem(item.id, {
        x: Math.round(dragRef.current.originX + dx),
        y: Math.round(dragRef.current.originY + dy),
      });
    };

    const onUp = () => {
      dragRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Bottom-right corner resize handle (hold Shift to preserve aspect ratio!)
  const handleResizePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 || locked) return;
    e.stopPropagation();
    pushHistory();
    resizeRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      originW: item.width,
      originH: item.height,
      aspect: item.width / Math.max(1, item.height),
    };

    const onMove = (ev: PointerEvent) => {
      if (!resizeRef.current) return;
      const dx = (ev.clientX - resizeRef.current.startX) / viewport.zoom;
      const dy = (ev.clientY - resizeRef.current.startY) / viewport.zoom;
      let nextW = Math.max(80, Math.round(resizeRef.current.originW + dx));
      let nextH = Math.max(80, Math.round(resizeRef.current.originH + dy));
      if (ev.shiftKey) {
        nextH = Math.max(80, Math.round(nextW / resizeRef.current.aspect));
      }
      updateItem(item.id, { width: nextW, height: nextH });
    };

    const onUp = () => {
      resizeRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const cycleFill = (e: React.MouseEvent) => {
    e.stopPropagation();
    const curIdx = FRAME_FILLS.findIndex((f) => f.color === item.bgColor);
    const next = FRAME_FILLS[(curIdx + 1) % FRAME_FILLS.length];
    updateItem(item.id, { bgColor: next.color });
    showToast(`Frame fill: ${next.label}`);
  };

  const cycleGuide = (e: React.MouseEvent) => {
    e.stopPropagation();
    const curIdx = FRAME_GUIDES.findIndex((g) => g.id === (item.guide ?? 'none'));
    const next = FRAME_GUIDES[(curIdx + 1) % FRAME_GUIDES.length];
    updateItem(item.id, { guide: next.id });
    showToast(`Composition guide: ${next.label}`);
  };

  const handleExportPng = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (exporting) return;
    setExporting(true);
    setLoadingMessage(`Exporting "${item.title || 'Frame'}" PNG...`);
    try {
      const state = useCanvasStore.getState();
      const scale = 2;
      const outW = Math.max(1, Math.round(item.width * scale));
      const outH = Math.max(1, Math.round(item.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // 1. Frame paper background
      if (item.bgColor && item.bgColor !== 'transparent') {
        ctx.fillStyle = item.bgColor;
        ctx.fillRect(0, 0, outW, outH);
      }

      ctx.save();
      ctx.scale(scale, scale);
      ctx.translate(-item.x, -item.y);

      // 2. Render overlapping visible reference images & notes
      const otherItems = [...state.items]
        .filter((it) => it.id !== item.id && it.type !== 'frame' && it.visible !== false)
        .sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0));

      for (const it of otherItems) {
        const overlaps =
          it.x < item.x + item.width &&
          it.x + it.width > item.x &&
          it.y < item.y + item.height &&
          it.y + it.height > item.y;
        if (!overlaps) continue;

        ctx.save();
        ctx.globalAlpha = it.opacity ?? 1;
        if (it.type === 'image') {
          const imgIt = it as ImageItem;
          const img = await loadImage(imgIt.src);
          if (img) {
            if (imgIt.flippedX) {
              ctx.translate(imgIt.x + imgIt.width, imgIt.y);
              ctx.scale(-1, 1);
              ctx.drawImage(img, 0, 0, imgIt.width, imgIt.height);
            } else {
              ctx.drawImage(img, imgIt.x, imgIt.y, imgIt.width, imgIt.height);
            }
          }
        } else if (it.type === 'note') {
          const note = it as NoteItem;
          ctx.fillStyle = note.bgColor || '#FFE8F0';
          ctx.fillRect(note.x, note.y, note.width, note.height);
        }
        ctx.restore();
      }

      // 3. Render visible sketch layers clipped to the frame (with Blend Modes & Clipping Masks!)
      const visibleLayers = [...state.layers]
        .filter((l) => l.visible)
        .sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0));

      let lastBaseLayerCanvas: HTMLCanvasElement | null = null;
      for (const layer of visibleLayers) {
        const layerStrokes = state.strokes.filter((st) => (st.layerId ?? 'layer-1') === layer.id);
        const lCanvas = document.createElement('canvas');
        lCanvas.width = outW;
        lCanvas.height = outH;
        const lCtx = lCanvas.getContext('2d');
        if (!lCtx) continue;
        if (layerStrokes.length > 0) {
          lCtx.save();
          lCtx.scale(scale, scale);
          lCtx.translate(-item.x, -item.y);
          for (const st of layerStrokes) {
            renderStroke(lCtx, st);
          }
          lCtx.restore();
        }
        if (layer.clippedToBelow && lastBaseLayerCanvas) {
          lCtx.save();
          lCtx.setTransform(1, 0, 0, 1, 0, 0);
          lCtx.globalCompositeOperation = 'destination-in';
          lCtx.drawImage(lastBaseLayerCanvas, 0, 0);
          lCtx.restore();
        } else if (!layer.clippedToBelow) {
          lastBaseLayerCanvas = lCanvas;
        }
        if (layerStrokes.length > 0) {
          ctx.save();
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.globalAlpha = layer.opacity ?? 1;
          const bm = layer.blendMode ?? 'normal';
          ctx.globalCompositeOperation = bm === 'normal' ? 'source-over' : bm;
          ctx.drawImage(lCanvas, 0, 0);
          ctx.restore();
        }
      }

      ctx.restore();

      const dataUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      const safeName = (item.title || 'sparkie-frame').replace(/[\\/:*?"<>|]/g, '_').trim();
      a.download = `${safeName || 'sparkie-frame'}.png`;
      a.href = dataUrl;
      a.click();
      showToast(`Exported "${safeName}.png" (${item.width}×${item.height} @2x) ✦`);
    } catch {
      showToast('Could not export frame PNG');
    } finally {
      setExporting(false);
      setLoadingMessage(null);
    }
  };

  const commitRename = () => {
    const trimmed = nameDraft.trim();
    if (trimmed) updateItem(item.id, { title: trimmed });
    else setNameDraft(item.title);
    setIsRenaming(false);
  };

  const guide = item.guide ?? 'none';
  const invScale = Math.max(0.65, Math.min(2.2, 1 / viewport.zoom));

  return (
    <div
      ref={frameBoxRef}
      className={`absolute group ${
        isDeleting ? 'sparkie-card-poof' : isFreshRef.current ? 'sparkie-card-pop' : ''
      }`}
      style={{
        left: item.x,
        top: item.y,
        width: item.width,
        height: item.height,
        opacity: item.opacity ?? 1,
        transform: item.rotation ? `rotate(${item.rotation}deg)` : undefined,
        pointerEvents: 'none',
      }}
    >
      {/* Figma-Style Floating Top-Left Frame Header (ALWAYS clickable even in Brush Mode!) */}
      <div
        onPointerDown={handleHeaderPointerDown}
        className="absolute left-0 flex items-center gap-1.5 select-none"
        style={{
          bottom: '100%',
          marginBottom: `${6 * invScale}px`,
          transformOrigin: 'bottom left',
          transform: `scale(${invScale})`,
          pointerEvents: 'auto',
          cursor: isSelectMode && !locked ? 'grab' : 'pointer',
        }}
      >
        <div
          className="flex items-center gap-1.5 px-2 py-0.5 rounded-lg border shadow-sm transition-all"
          style={{
            background: isSelected ? 'var(--accent)' : 'var(--bg-surface)',
            borderColor: isSelected ? 'var(--accent)' : 'var(--border-subtle)',
            color: isSelected ? '#FFFFFF' : 'var(--text-main)',
          }}
        >
          <Frame size={11} className="shrink-0" />
          {isRenaming ? (
            <input
              type="text"
              autoFocus
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              onBlur={commitRename}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitRename();
                if (e.key === 'Escape') {
                  setNameDraft(item.title);
                  setIsRenaming(false);
                }
              }}
              onPointerDown={(e) => e.stopPropagation()}
              className="w-28 bg-white/90 text-[#3D2530] text-[11px] font-bold px-1 rounded outline-none"
            />
          ) : (
            <span
              onDoubleClick={(e) => {
                e.stopPropagation();
                setNameDraft(item.title);
                setIsRenaming(true);
              }}
              className="text-[11px] font-bold max-w-[160px] truncate"
              title="Drag to move frame • Double-click to rename"
            >
              {item.title}
            </span>
          )}
          <span
            className="text-[9px] font-mono opacity-80"
            style={{ color: isSelected ? '#FFFFFF' : 'var(--text-muted)' }}
          >
            {Math.round(item.width)}×{Math.round(item.height)}
          </span>
          {frameLayers.length > 0 && (
            <span
              className="text-[9px] font-bold px-1 rounded"
              style={{
                background: isActiveFrameLayer
                  ? isSelected
                    ? 'rgba(255,255,255,0.25)'
                    : 'var(--accent-soft)'
                  : 'rgba(0,0,0,0.06)',
                color: isSelected ? '#FFFFFF' : 'var(--accent)',
              }}
              title={`${frameLayers.length} clipped sketch layer(s) inside this frame`}
            >
              {frameLayers.length}L
            </span>
          )}
        </div>

        {/* Quick Frame Actions (+ Layer, Fill, Guide, Export PNG, Delete) — ALWAYS clickable even in Brush Mode! */}
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className={`flex items-center gap-0.5 px-1 py-0.5 rounded-lg border shadow-sm transition-opacity ${
            isSelected ? 'opacity-100' : 'opacity-75 hover:opacity-100'
          }`}
          style={{
            background: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-main)',
          }}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              addLayerToFrame(item.id);
            }}
            className="h-5 px-1.5 rounded-md flex items-center gap-0.5 text-[9px] font-bold hover:bg-black/5"
            style={{ color: 'var(--accent)' }}
            title="Add a clipped sketch layer inside this frame (moves with frame!)"
          >
            <Layers size={10} />
            <span>+Layer</span>
          </button>
          <button
            type="button"
            onClick={cycleFill}
            className="w-5 h-5 rounded-md flex items-center justify-center hover:bg-black/5"
            title="Cycle paper fill (White / Warm / Dark / Transparent)"
          >
            <Palette size={11} />
          </button>
          <button
            type="button"
            onClick={cycleGuide}
            className="w-5 h-5 rounded-md flex items-center justify-center hover:bg-black/5"
            style={{ color: guide !== 'none' ? 'var(--accent)' : undefined }}
            title="Cycle composition guide (None / Rule of Thirds / Center / Golden)"
          >
            <Grid3X3 size={11} />
          </button>
          <button
            type="button"
            onClick={handleExportPng}
            disabled={exporting}
            className="w-5 h-5 rounded-md flex items-center justify-center hover:bg-black/5"
            style={{ color: 'var(--accent)' }}
            title="Export Frame as crisp 2x PNG"
          >
            <Download size={11} />
          </button>
          <button
            type="button"
            onPointerDown={handleRotatePointerDown}
            onDoubleClick={(e) => {
              e.stopPropagation();
              updateItem(item.id, { rotation: 0 });
              showToast('Reset frame rotation to 0°');
            }}
            className="w-5 h-5 rounded-md flex items-center justify-center hover:bg-black/5 cursor-sparkie-rotate touch-none"
            title="Drag to rotate frame (Shift snaps 15° • Double-click resets to 0°)"
          >
            <RotateCw size={11} />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              deleteItem(item.id);
            }}
            className="w-5 h-5 rounded-md flex items-center justify-center hover:text-red-500 hover:bg-black/5"
            title="Delete Frame"
          >
            <Trash2 size={11} />
          </button>
        </div>
      </div>

      {/* Frame Artboard Surface — pointer-events-none when drawing so brushes sketch right on top! */}
      <div
        onPointerDown={isSelectMode ? handleHeaderPointerDown : undefined}
        className="w-full h-full relative rounded-sm transition-shadow"
        style={{
          background: item.bgColor === 'transparent' ? 'transparent' : item.bgColor,
          boxShadow: isSelected
            ? '0 0 0 2px var(--accent), 0 12px 32px rgba(61, 37, 48, 0.12)'
            : '0 0 0 1.5px rgba(229, 115, 153, 0.38), 0 8px 24px rgba(61, 37, 48, 0.08)',
          pointerEvents: isSelectMode ? 'auto' : 'none',
          cursor: isSelectMode && !locked ? 'move' : 'inherit',
        }}
      >
        {/* Composition Guides SVG Overlay */}
        {guide !== 'none' && (
          <svg
            className="absolute inset-0 w-full h-full pointer-events-none"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
          >
            {guide === 'thirds' && (
              <g stroke="var(--accent)" strokeOpacity="0.45" strokeWidth="0.45" strokeDasharray="1.5 1.2">
                <line x1="33.33" y1="0" x2="33.33" y2="100" />
                <line x1="66.67" y1="0" x2="66.67" y2="100" />
                <line x1="0" y1="33.33" x2="100" y2="33.33" />
                <line x1="0" y1="66.67" x2="100" y2="66.67" />
              </g>
            )}
            {guide === 'center' && (
              <g stroke="var(--accent)" strokeOpacity="0.45" strokeWidth="0.45" strokeDasharray="1.5 1.2">
                <line x1="50" y1="0" x2="50" y2="100" />
                <line x1="0" y1="50" x2="100" y2="50" />
                <line x1="0" y1="0" x2="100" y2="100" strokeOpacity="0.22" />
                <line x1="100" y1="0" x2="0" y2="100" strokeOpacity="0.22" />
              </g>
            )}
            {guide === 'golden' && (
              <g stroke="var(--accent)" strokeOpacity="0.45" strokeWidth="0.45" strokeDasharray="1.5 1.2">
                <line x1="38.2" y1="0" x2="38.2" y2="100" />
                <line x1="61.8" y1="0" x2="61.8" y2="100" />
                <line x1="0" y1="38.2" x2="100" y2="38.2" />
                <line x1="0" y1="61.8" x2="100" y2="61.8" />
              </g>
            )}
          </svg>
        )}

        {/* Bottom-Right Resize Handle (when selected in Select mode) */}
        {isSelected && isSelectMode && !locked && (
          <div
            onPointerDown={handleResizePointerDown}
            className="absolute -right-2 -bottom-2 w-4 h-4 rounded-full border-2 shadow-md cursor-nwse-resize"
            style={{
              background: '#FFFFFF',
              borderColor: 'var(--accent)',
              transform: `scale(${invScale})`,
            }}
            title="Drag to resize frame (Hold Shift to lock aspect ratio)"
          />
        )}
      </div>
    </div>
  );
};
