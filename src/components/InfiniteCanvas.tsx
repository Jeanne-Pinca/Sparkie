import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useCanvasStore } from '../store/useCanvasStore';
import { ImageCard } from './ImageCard';
import { NoteCard } from './NoteCard';
import { PaletteCard } from './PaletteCard';
import { SwatchCard } from './SwatchCard';
import { TextCard } from './TextCard';
import {
  drawEraserSegment,
  drawPencilSegment,
  getBrushCursorDiameter,
  hitTestStroke,
  renderStroke,
} from '../utils/strokes';
import type { BrushType, StrokeItem, StrokePoint } from '../types/canvas';

const BRUSH_TOOLS: BrushType[] = ['fountain', 'highlighter', 'dotted', 'pencil', 'soft'];

function isBrushTool(tool: string): tool is BrushType {
  return BRUSH_TOOLS.includes(tool as BrushType);
}

export const InfiniteCanvas: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  // Dual-canvas CSP architecture:
  // 1) staticCanvasRef: holds all finished strokes (never redrawn during active drawing!)
  // 2) liveCanvasRef: holds ONLY the single active stroke being drawn right now (zero lag!)
  const staticCanvasRef = useRef<HTMLCanvasElement>(null);
  const liveCanvasRef = useRef<HTMLCanvasElement>(null);
  const brushCursorRef = useRef<HTMLDivElement>(null);

  const items = useCanvasStore((s) => s.items);
  const strokes = useCanvasStore((s) => s.strokes);
  const tool = useCanvasStore((s) => s.tool);
  const brushColor = useCanvasStore((s) => s.brushColor);
  const brushSize = useCanvasStore((s) => s.brushSize);
  const brushOpacity = useCanvasStore((s) => s.brushOpacity);
  const isTransparentColor = useCanvasStore((s) => s.isTransparentColor);
  const eraserMode = useCanvasStore((s) => s.eraserMode);
  const stabilization = useCanvasStore((s) => s.stabilization);
  const showDotGrid = useCanvasStore((s) => s.showDotGrid);
  const showBrushCursorSetting = useCanvasStore((s) => s.showBrushCursor);
  const viewport = useCanvasStore((s) => s.viewport);

  const setViewport = useCanvasStore((s) => s.setViewport);
  const selectItem = useCanvasStore((s) => s.selectItem);
  const setSelectedIds = useCanvasStore((s) => s.setSelectedIds);
  const selectAll = useCanvasStore((s) => s.selectAll);
  const deleteSelected = useCanvasStore((s) => s.deleteSelected);
  const addImage = useCanvasStore((s) => s.addImage);
  const addNote = useCanvasStore((s) => s.addNote);
  const addText = useCanvasStore((s) => s.addText);
  const addPalette = useCanvasStore((s) => s.addPalette);
  const addStroke = useCanvasStore((s) => s.addStroke);
  const deleteStroke = useCanvasStore((s) => s.deleteStroke);
  const showToast = useCanvasStore((s) => s.showToast);

  const [spacePressed, setSpacePressed] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [marquee, setMarquee] = useState<{
    startX: number;
    startY: number;
    currX: number;
    currY: number;
  } | null>(null);

  const panRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const activeStrokeRef = useRef<StrokeItem | null>(null);
  const isStrokeErasingRef = useRef(false);
  const lastPressureRef = useRef<number>(0.5);

  const showBrushCircle =
    showBrushCursorSetting && !spacePressed && (isBrushTool(tool) || tool === 'eraser');
  const circleDiameterPx = showBrushCircle
    ? Math.max(6, getBrushCursorDiameter(tool as BrushType | 'eraser', brushSize) * viewport.zoom)
    : 0;

  const screenToWorld = useCallback(
    (clientX: number, clientY: number) => {
      const rect = containerRef.current?.getBoundingClientRect();
      const sx = clientX - (rect?.left ?? 0);
      const sy = clientY - (rect?.top ?? 0);
      return {
        x: (sx - viewport.x) / viewport.zoom,
        y: (sy - viewport.y) / viewport.zoom,
      };
    },
    [viewport]
  );

  const syncCanvasSize = useCallback((canvas: HTMLCanvasElement | null) => {
    const container = containerRef.current;
    if (!canvas || !container) return null;
    const rect = container.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const targetW = Math.round(rect.width * dpr);
    const targetH = Math.round(rect.height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;
    }
    return { rect, dpr };
  }, []);

  // Redraw STATIC layer ONLY when committed strokes or viewport change (never during active strokes!)
  const redrawStatic = useCallback(() => {
    const canvas = staticCanvasRef.current;
    const sized = syncCanvasSize(canvas);
    if (!canvas || !sized) return;
    syncCanvasSize(liveCanvasRef.current);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(sized.dpr, 0, 0, sized.dpr, 0, 0);
    ctx.clearRect(0, 0, sized.rect.width, sized.rect.height);

    ctx.save();
    ctx.translate(viewport.x, viewport.y);
    ctx.scale(viewport.zoom, viewport.zoom);
    for (const stroke of strokes) {
      renderStroke(ctx, stroke, true);
    }
    ctx.restore();
  }, [strokes, viewport, syncCanvasSize]);

  // Clear live canvas
  const clearLiveCanvas = useCallback(() => {
    const canvas = liveCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { desynchronized: true });
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }, []);

  // Redraw ONLY the single active stroke on the live canvas (used for Fountain & Highlighter)
  const redrawLiveFull = useCallback(() => {
    const canvas = liveCanvasRef.current;
    const stroke = activeStrokeRef.current;
    const sized = syncCanvasSize(canvas);
    if (!canvas || !sized || !stroke) return;

    const ctx = canvas.getContext('2d', { desynchronized: true });
    if (!ctx) return;

    ctx.setTransform(sized.dpr, 0, 0, sized.dpr, 0, 0);
    ctx.clearRect(0, 0, sized.rect.width, sized.rect.height);

    ctx.save();
    ctx.translate(viewport.x, viewport.y);
    ctx.scale(viewport.zoom, viewport.zoom);
    renderStroke(ctx, stroke, false);
    ctx.restore();
  }, [viewport, syncCanvasSize]);

  useEffect(() => {
    redrawStatic();
    const onResize = () => redrawStatic();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [redrawStatic]);

  // Helper to read an image File/Blob and place it on the canvas
  const placeImageFile = useCallback(
    (file: File, worldX: number, worldY: number) => {
      const reader = new FileReader();
      reader.onload = () => {
        const src = reader.result as string;
        const img = new Image();
        img.onload = () => {
          const maxDim = 320;
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const w = Math.max(140, Math.round(img.width * scale));
          const h = Math.max(110, Math.round(img.height * scale));
          addImage(src, file.name || 'pasted_ref.png', worldX - w / 2, worldY - h / 2, w, h + 28);
        };
        img.src = src;
      };
      reader.readAsDataURL(file);
    },
    [addImage]
  );

  // Spacebar pan + Delete selected item + Ctrl+A + Ctrl+V paste image
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const inInput = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA';

      if (e.code === 'Space' && !inInput) {
        e.preventDefault();
        setSpacePressed(true);
      }

      if ((e.key === 'Delete' || e.key === 'Backspace') && !inInput) {
        if (useCanvasStore.getState().selectedIds.length > 0) {
          deleteSelected();
        }
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a' && !inInput) {
        e.preventDefault();
        selectAll();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
    };

    const onPaste = (e: ClipboardEvent) => {
      const itemsList = e.clipboardData?.items;
      if (!itemsList) return;
      for (const item of itemsList) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            const rect = containerRef.current?.getBoundingClientRect();
            const centerX = (rect?.width ?? 800) / 2;
            const centerY = (rect?.height ?? 600) / 2;
            const vp = useCanvasStore.getState().viewport;
            const wx = (centerX - vp.x) / vp.zoom;
            const wy = (centerY - vp.y) / vp.zoom;
            placeImageFile(file, wx, wy);
            showToast('Pasted image onto canvas');
          }
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('paste', onPaste);
    };
  }, [placeImageFile, showToast, deleteSelected, selectAll]);

  // Smooth zoom toward cursor
  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;

    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    const zoomFactor = e.deltaY < 0 ? 1.09 : 0.92;
    const nextZoom = Math.min(3.5, Math.max(0.25, viewport.zoom * zoomFactor));

    const worldX = (mouseX - viewport.x) / viewport.zoom;
    const worldY = (mouseY - viewport.y) / viewport.zoom;

    setViewport({
      zoom: nextZoom,
      x: mouseX - worldX * nextZoom,
      y: mouseY - worldY * nextZoom,
    });
  };

  // Update the CSP-style brush circle cursor directly via DOM transform (0 React re-renders!)
  const moveBrushCursor = (clientX: number, clientY: number) => {
    const el = brushCursorRef.current;
    const rect = containerRef.current?.getBoundingClientRect();
    if (!el || !rect) return;
    el.style.opacity = '1';
    el.style.transform = `translate3d(${clientX - rect.left}px, ${clientY - rect.top}px, 0) translate(-50%, -50%)`;
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (showBrushCircle) moveBrushCursor(e.clientX, e.clientY);

    // Middle-click, Space+click, or Hand tool => Pan
    if (e.button === 1 || spacePressed || tool === 'hand') {
      panRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        origX: viewport.x,
        origY: viewport.y,
      };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }

    const isPenEraser = e.pointerType === 'pen' && (e.buttons === 32 || e.button === 5);
    if (e.button !== 0 && !isPenEraser) return;

    const world = screenToWorld(e.clientX, e.clientY);

    if (isPenEraser || tool === 'eraser') {
      if (eraserMode === 'stroke') {
        isStrokeErasingRef.current = true;
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        const hit = strokes.find((st) => hitTestStroke(st, world.x, world.y, 16 / viewport.zoom));
        if (hit) deleteStroke(hit.id);
        return;
      }
      // Precise Eraser mode: creates a destination-out eraser stroke!
      selectItem(null);
      const isPen = e.pointerType === 'pen';
      const initialPressure = isPen ? Math.max(0.05, e.pressure) : 0.5;
      lastPressureRef.current = initialPressure;
      activeStrokeRef.current = {
        id: `er-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        brush: 'fountain',
        color: '#000000',
        size: brushSize,
        opacity: 1,
        points: [[world.x, world.y, initialPressure]],
        isPen,
        isEraser: true,
      };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }

    if (tool === 'select') {
      if (!e.shiftKey) selectItem(null);
      setMarquee({ startX: world.x, startY: world.y, currX: world.x, currY: world.y });
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }

    if (tool === 'note') {
      addNote(world.x - 120, world.y - 80);
      return;
    }

    if (tool === 'text') {
      addText(world.x - 10, world.y - 18);
      return;
    }

    if (tool === 'palette') {
      addPalette(world.x - 120, world.y - 120);
      return;
    }

    if (isBrushTool(tool)) {
      selectItem(null);
      clearLiveCanvas();
      const isPen = e.pointerType === 'pen';
      const initialPressure = isPen ? Math.max(0.05, e.pressure) : 0.5;
      lastPressureRef.current = initialPressure;

      const point: StrokePoint = [world.x, world.y, initialPressure];
      activeStrokeRef.current = {
        id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        brush: tool,
        color: brushColor,
        size: brushSize,
        opacity: brushOpacity,
        points: [point],
        isPen,
        isEraser: isTransparentColor,
      };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (showBrushCircle) moveBrushCursor(e.clientX, e.clientY);

    if (panRef.current) {
      setViewport({
        ...viewport,
        x: panRef.current.origX + (e.clientX - panRef.current.startX),
        y: panRef.current.origY + (e.clientY - panRef.current.startY),
      });
      return;
    }

    if (marquee) {
      const world = screenToWorld(e.clientX, e.clientY);
      const nextMarquee = { ...marquee, currX: world.x, currY: world.y };
      setMarquee(nextMarquee);

      const minX = Math.min(nextMarquee.startX, nextMarquee.currX);
      const maxX = Math.max(nextMarquee.startX, nextMarquee.currX);
      const minY = Math.min(nextMarquee.startY, nextMarquee.currY);
      const maxY = Math.max(nextMarquee.startY, nextMarquee.currY);

      const hits = items
        .filter(
          (it) =>
            it.x < maxX && it.x + it.width > minX && it.y < maxY && it.y + it.height > minY
        )
        .map((it) => it.id);
      setSelectedIds(hits);
      return;
    }

    if (isStrokeErasingRef.current) {
      const world = screenToWorld(e.clientX, e.clientY);
      const hit = useCanvasStore
        .getState()
        .strokes.find((st) => hitTestStroke(st, world.x, world.y, 16 / viewport.zoom));
      if (hit) deleteStroke(hit.id);
      return;
    }

    if (activeStrokeRef.current) {
      const stroke = activeStrokeRef.current;
      const nativeEvent = e.nativeEvent as PointerEvent;
      const events =
        typeof nativeEvent.getCoalescedEvents === 'function'
          ? nativeEvent.getCoalescedEvents()
          : [nativeEvent];
      const samples = events.length > 0 ? events : [nativeEvent];

      const pts = stroke.points;
      const startIndex = pts.length;
      // CSP-style real-time stroke stabilizer (0% = instant raw, 100% = silky smooth pull)
      const smoothAlpha = stabilization > 0 ? 1 - (stabilization / 100) * 0.86 : 1;

      for (const ev of samples) {
        const rawWorld = screenToWorld(ev.clientX, ev.clientY);
        const prev = pts[pts.length - 1];
        const wx = prev ? prev[0] + (rawWorld.x - prev[0]) * smoothAlpha : rawWorld.x;
        const wy = prev ? prev[1] + (rawWorld.y - prev[1]) * smoothAlpha : rawWorld.y;

        if (prev && Math.hypot(wx - prev[0], wy - prev[1]) < 0.7 / viewport.zoom) {
          continue;
        }
        let pressure = 0.5;
        if (stroke.isPen) {
          const rawP = ev.pressure > 0 ? ev.pressure : lastPressureRef.current;
          pressure = lastPressureRef.current * 0.3 + rawP * 0.7;
          lastPressureRef.current = pressure;
        }
        pts.push([wx, wy, pressure]);
      }

      if (pts.length === startIndex) return;

      // Precise Eraser / CSP 'C' Transparent Pen: erase live on staticCanvas in O(1)!
      if (stroke.isEraser) {
        const canvas = staticCanvasRef.current;
        const sized = syncCanvasSize(canvas);
        const ctx = canvas?.getContext('2d');
        if (ctx && sized) {
          ctx.save();
          ctx.setTransform(sized.dpr, 0, 0, sized.dpr, 0, 0);
          ctx.translate(viewport.x, viewport.y);
          ctx.scale(viewport.zoom, viewport.zoom);
          const eraseWidth =
            stroke.brush === 'highlighter' ? Math.max(12, stroke.size * 2.6) : stroke.size;
          for (let i = Math.max(1, startIndex); i < pts.length; i++) {
            drawEraserSegment(ctx, eraseWidth, pts[i - 1], pts[i]);
          }
          ctx.restore();
        }
        return;
      }

      // O(1) instant incremental drawing for Pencil (zero latency!)
      if (stroke.brush === 'pencil') {
        const canvas = liveCanvasRef.current;
        const sized = syncCanvasSize(canvas);
        const ctx = canvas?.getContext('2d', { desynchronized: true });
        if (ctx && sized) {
          ctx.save();
          ctx.setTransform(sized.dpr, 0, 0, sized.dpr, 0, 0);
          ctx.translate(viewport.x, viewport.y);
          ctx.scale(viewport.zoom, viewport.zoom);
          const op = stroke.opacity ?? 1;
          for (let i = Math.max(1, startIndex); i < pts.length; i++) {
            drawPencilSegment(ctx, stroke.color, stroke.size, op, stroke.isPen, pts[i - 1], pts[i], i);
          }
          ctx.restore();
        }
      } else {
        // Ballpoint, Soft Brush, Highlighter & Dotted: draw ONLY the 1 active stroke on liveCanvas!
        redrawLiveFull();
      }
    }
  };

  const handlePointerUp = () => {
    if (panRef.current) panRef.current = null;
    if (marquee) setMarquee(null);
    if (isStrokeErasingRef.current) isStrokeErasingRef.current = false;

    if (activeStrokeRef.current) {
      const finished = activeStrokeRef.current;
      activeStrokeRef.current = null;
      clearLiveCanvas();
      if (finished.points.length > 1) {
        addStroke(finished);
      }
    }
  };

  const handlePointerLeave = () => {
    if (brushCursorRef.current) {
      brushCursorRef.current.style.opacity = '0';
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingOver(false);
    const files = Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith('image/'));
    if (!files.length) return;
    const world = screenToWorld(e.clientX, e.clientY);
    files.forEach((file, idx) => {
      placeImageFile(file, world.x + idx * 32, world.y + idx * 32);
    });
    showToast(`Added ${files.length} image${files.length > 1 ? 's' : ''}`);
  };

  const gridSpacing = 24 * viewport.zoom;
  const cursorClass =
    spacePressed || tool === 'hand'
      ? 'cursor-grab active:cursor-grabbing'
      : showBrushCircle
      ? 'cursor-none'
      : tool === 'note' || tool === 'palette'
      ? 'cursor-sparkie-draw'
      : tool === 'text'
      ? 'cursor-text'
      : 'cursor-sparkie-select';

  return (
    <div
      ref={containerRef}
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onPointerLeave={handlePointerLeave}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingOver(true);
      }}
      onDragLeave={() => setIsDraggingOver(false)}
      onDrop={handleDrop}
      className={`relative flex-1 w-full h-full overflow-hidden touch-none ${cursorClass}`}
      style={{
        backgroundColor: 'var(--bg-canvas)',
        backgroundImage: showDotGrid
          ? `radial-gradient(var(--dot-color) ${Math.max(1, 1.35 * viewport.zoom)}px, transparent ${Math.max(1, 1.35 * viewport.zoom)}px)`
          : 'none',
        backgroundSize: `${gridSpacing}px ${gridSpacing}px`,
        backgroundPosition: `${viewport.x}px ${viewport.y}px`,
      }}
    >
      {/* World-Transformed Card Layer */}
      <div
        className="absolute inset-0 origin-top-left"
        style={{
          transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
        }}
      >
        {items.map((item) => {
          if (item.type === 'image') return <ImageCard key={item.id} item={item} />;
          if (item.type === 'note') return <NoteCard key={item.id} item={item} />;
          if (item.type === 'swatch') return <SwatchCard key={item.id} item={item} />;
          if (item.type === 'text') return <TextCard key={item.id} item={item} />;
          return <PaletteCard key={item.id} item={item} />;
        })}

        {/* Multi-Select Marquee Box */}
        {marquee && (
          <div
            className="absolute pointer-events-none rounded-xl border-2 border-dashed z-50"
            style={{
              left: Math.min(marquee.startX, marquee.currX),
              top: Math.min(marquee.startY, marquee.currY),
              width: Math.abs(marquee.currX - marquee.startX),
              height: Math.abs(marquee.currY - marquee.startY),
              borderColor: 'var(--accent)',
              background: 'var(--accent-soft)',
            }}
          />
        )}
      </div>

      {/* Layer 1: Static Committed Strokes Canvas */}
      <canvas ref={staticCanvasRef} className="absolute inset-0 pointer-events-none z-30" />

      {/* Layer 2: Ultra-Low-Latency Live Active Stroke Canvas */}
      <canvas ref={liveCanvasRef} className="absolute inset-0 pointer-events-none z-30" />

      {/* CSP-style Exact-Size Circle Brush Cursor */}
      {showBrushCircle && (
        <div
          ref={brushCursorRef}
          className="absolute top-0 left-0 pointer-events-none z-50 rounded-full flex items-center justify-center"
          style={{
            width: circleDiameterPx,
            height: circleDiameterPx,
            opacity: 0,
            border: '1.5px solid rgba(28, 28, 30, 0.85)',
            boxShadow: 'inset 0 0 0 1px rgba(255, 255, 255, 0.85), 0 0 0 1px rgba(255, 255, 255, 0.5)',
            willChange: 'transform',
          }}
        >
          <span
            className="w-1 h-1 rounded-full"
            style={{ background: tool === 'eraser' ? '#1C1C1E' : brushColor }}
          />
        </div>
      )}

      {/* Drag & Drop Overlay */}
      {isDraggingOver && (
        <div
          className="absolute inset-4 z-50 rounded-3xl border-2 border-dashed flex items-center justify-center pointer-events-none backdrop-blur-[2px]"
          style={{ borderColor: 'var(--accent)', background: 'var(--accent-soft)' }}
        >
          <div
            className="px-5 py-3 rounded-2xl text-sm font-semibold shadow-lg"
            style={{ background: 'var(--bg-surface)', color: 'var(--text-main)' }}
          >
            Drop reference images onto your Sparkie board ✦
          </div>
        </div>
      )}
    </div>
  );
};
