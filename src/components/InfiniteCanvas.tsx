import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Eraser, Minus, PaintBucket, Plus, SquareDashed, X } from 'lucide-react';
import { useCanvasStore } from '../store/useCanvasStore';
import { ImageCard } from './ImageCard';
import { NoteCard } from './NoteCard';
import { PaletteCard } from './PaletteCard';
import { SwatchCard } from './SwatchCard';
import { TextCard } from './TextCard';
import {
  drawBallpointSegment,
  drawEraserSegment,
  drawPencilSegment,
  drawSoftBrushSegment,
  getBrushCursorDiameter,
  hitTestStroke,
  preloadStampImage,
  renderStroke,
} from '../utils/strokes';
import {
  getSelectionBounds,
  selectionToSvgPath,
  traceSelectionPath,
  translateSelection,
} from '../utils/selection';
import { sampleSparkiePixel } from '../utils/canvasSampler';
import { getColorName } from '../utils/colorNames';
import type { BrushType, SelectionRegion, StrokeItem, StrokePoint } from '../types/canvas';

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
  const backStaticCanvasRef = useRef<HTMLCanvasElement>(null);
  const liveCanvasRef = useRef<HTMLCanvasElement>(null);
  // CSP-style Per-Layer Pixel Cache: each layer keeps its own rasterized pixel buffer
  // so lifting your pen only stamps the 1 new stroke (O(1) ~0.2ms) instead of redrawing all past strokes!
  const layerCacheRef = useRef<Map<string, HTMLCanvasElement>>(new Map());
  const cacheMetaRef = useRef<{
    strokeCount: number;
    lastStrokeId: string | null;
    vpKey: string;
    width: number;
    height: number;
  }>({ strokeCount: -1, lastStrokeId: null, vpKey: '', width: 0, height: 0 });
  const brushCursorRef = useRef<HTMLDivElement>(null);

  const items = useCanvasStore((s) => s.items);
  const strokes = useCanvasStore((s) => s.strokes);
  const layers = useCanvasStore((s) => s.layers);
  const activeLayerId = useCanvasStore((s) => s.activeLayerId);
  const tool = useCanvasStore((s) => s.tool);
  const brushColor = useCanvasStore((s) => s.brushColor);
  const brushSize = useCanvasStore((s) => s.brushSize);
  const brushOpacity = useCanvasStore((s) => s.brushOpacity);
  const brushHardness = useCanvasStore((s) => s.brushHardness);
  const isTransparentColor = useCanvasStore((s) => s.isTransparentColor);
  const eraserMode = useCanvasStore((s) => s.eraserMode);
  const lassoMode = useCanvasStore((s) => s.lassoMode);
  const selectionRegion = useCanvasStore((s) => s.selectionRegion);
  const stabilization = useCanvasStore((s) => s.stabilization);
  const showDotGrid = useCanvasStore((s) => s.showDotGrid);
  const showBrushCursorSetting = useCanvasStore((s) => s.showBrushCursor);
  const eyedropperTarget = useCanvasStore((s) => s.eyedropperTarget);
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
  const setBrushColor = useCanvasStore((s) => s.setBrushColor);
  const setBrushSize = useCanvasStore((s) => s.setBrushSize);
  const setTool = useCanvasStore((s) => s.setTool);
  const setLassoMode = useCanvasStore((s) => s.setLassoMode);
  const applyLassoPolygon = useCanvasStore((s) => s.applyLassoPolygon);
  const setSelectionRegion = useCanvasStore((s) => s.setSelectionRegion);
  const commitSelectionPixelMove = useCanvasStore((s) => s.commitSelectionPixelMove);
  const clearSelection = useCanvasStore((s) => s.clearSelection);
  const fillSelection = useCanvasStore((s) => s.fillSelection);
  const eraseSelection = useCanvasStore((s) => s.eraseSelection);
  const showToast = useCanvasStore((s) => s.showToast);

  const [spacePressed, setSpacePressed] = useState(false);
  const [altPressed, setAltPressed] = useState(false);
  const [altPreviewHex, setAltPreviewHex] = useState<string | null>(null);
  const [quickBrushMenu, setQuickBrushMenu] = useState<{ x: number; y: number } | null>(null);
  const [resizingBrush, setResizingBrush] = useState<{ x: number; y: number; size: number } | null>(null);
  const [liveLassoPoints, setLiveLassoPoints] = useState<[number, number][] | null>(null);
  const liveLassoRef = useRef<[number, number][] | null>(null);
  const lassoShiftRef = useRef(false);
  // Persistent CSP Floating Selection: cut ONCE on first Ctrl+Drag, glide freely over other scribbles
  // across multiple drags, and commit only when deselecting (Ctrl+D), pressing Enter, or starting a new action!
  const floatingSelectionRef = useRef<{
    origRegion: SelectionRegion;
    bounds: { minX: number; minY: number; width: number; height: number };
    cutCanvas: HTMLCanvasElement;
    hasPixels: boolean;
    offsetX: number; // screen px offset from original lift
    offsetY: number;
    layerId: string;
  } | null>(null);
  const selectionDragRef = useRef<{
    startX: number;
    startY: number;
    baseOffsetX: number;
    baseOffsetY: number;
  } | null>(null);
  const altLoupeRef = useRef<HTMLDivElement>(null);
  const isAltSamplingRef = useRef(false);
  const lastCursorPosRef = useRef<{ x: number; y: number }>({ x: 320, y: 240 });
  const brushResizeRef = useRef<{ startX: number; origSize: number; anchorX: number; anchorY: number } | null>(null);
  const ctrlShiftCleanRef = useRef(false);
  const altHoldTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [marquee, setMarquee] = useState<{
    startX: number;
    startY: number;
    currX: number;
    currY: number;
  } | null>(null);

  const panRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const isPanningRef = useRef(false);
  const panOffsetRef = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const activeStrokeRef = useRef<StrokeItem | null>(null);
  const isStrokeErasingRef = useRef(false);
  const lastPressureRef = useRef<number>(0.5);
  const canvasRectRef = useRef<{ left: number; top: number; width: number; height: number; dpr: number }>({
    left: 0,
    top: 0,
    width: 1200,
    height: 800,
    dpr: window.devicePixelRatio || 1,
  });

  const showBrushCircle =
    showBrushCursorSetting &&
    !spacePressed &&
    !altPressed &&
    !resizingBrush &&
    !eyedropperTarget &&
    (isBrushTool(tool) || tool === 'eraser');
  const circleDiameterPx = showBrushCircle
    ? Math.max(6, getBrushCursorDiameter(tool as BrushType | 'eraser', brushSize) * viewport.zoom)
    : 0;

  const screenToWorld = useCallback(
    (clientX: number, clientY: number) => {
      const { left, top } = canvasRectRef.current;
      const sx = clientX - left;
      const sy = clientY - top;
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
    canvasRectRef.current = { left: rect.left, top: rect.top, width: rect.width, height: rect.height, dpr };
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

  // Helper to composite all visible cached layer bitmaps onto front (above cards) or back (behind cards) canvases!
  const compositeVisibleLayers = useCallback(() => {
    const front = staticCanvasRef.current;
    const back = backStaticCanvasRef.current;
    if (!front) return;
    const fCtx = front.getContext('2d');
    const bCtx = back?.getContext('2d');
    if (!fCtx) return;

    fCtx.setTransform(1, 0, 0, 1, 0, 0);
    fCtx.clearRect(0, 0, front.width, front.height);
    if (back && bCtx) {
      bCtx.setTransform(1, 0, 0, 1, 0, 0);
      bCtx.clearRect(0, 0, back.width, back.height);
    }

    const visibleItems = items.filter((it) => it.visible !== false);
    const maxItemZ = visibleItems.reduce((acc, it) => Math.max(acc, it.zIndex), 0);

    // Sort drawing layers bottom-to-top by zIndex
    const sortedLayers = [...layers].sort((a, b) => a.zIndex - b.zIndex);

    for (const layer of sortedLayers) {
      if (!layer.visible || layer.opacity <= 0) continue;
      const lc = layerCacheRef.current.get(layer.id);
      if (!lc) continue;
      // Layers with zIndex < maxItemZ sit behind cards; layers >= maxItemZ sit on top of cards!
      const targetCtx = bCtx && visibleItems.length > 0 && layer.zIndex < maxItemZ ? bCtx : fCtx;
      targetCtx.save();
      targetCtx.setTransform(1, 0, 0, 1, 0, 0);
      targetCtx.globalAlpha = layer.opacity;
      targetCtx.drawImage(lc, 0, 0);
      targetCtx.restore();
    }
  }, [layers, items]);

  // CSP-style Per-Layer Pixel-Cached Static Renderer:
  // - Skips heavy rebuilds while actively panning (GPU translate3d handles 144fps pan!)
  // - On normal pen lift: already blitted synchronously from liveCanvas (0ms, 0 flicker!)
  // - On layer opacity/visibility change: zero stroke redraws, just re-composites cached layer bitmaps!
  // - On zoom/pan-end/undo/resize: cleanly rebuilds the pixel caches at crisp resolution.
  const redrawStatic = useCallback(() => {
    if (isPanningRef.current) return;

    const canvas = staticCanvasRef.current;
    const sized = syncCanvasSize(canvas);
    if (!canvas || !sized) return;
    syncCanvasSize(backStaticCanvasRef.current);
    syncCanvasSize(liveCanvasRef.current);

    // Reset any temporary GPU pan offset
    canvas.style.transform = '';
    if (backStaticCanvasRef.current) backStaticCanvasRef.current.style.transform = '';
    panOffsetRef.current = { dx: 0, dy: 0 };

    const fallbackLayerId = layers[0]?.id ?? 'layer-1';
    const vpKey = `${viewport.x.toFixed(2)},${viewport.y.toFixed(2)},${viewport.zoom.toFixed(4)}`;
    const meta = cacheMetaRef.current;

    const getLayerCanvas = (layerId: string): HTMLCanvasElement => {
      let lc = layerCacheRef.current.get(layerId);
      if (!lc) {
        lc = document.createElement('canvas');
        layerCacheRef.current.set(layerId, lc);
      }
      if (lc.width !== canvas.width || lc.height !== canvas.height) {
        lc.width = canvas.width;
        lc.height = canvas.height;
      }
      return lc;
    };

    const isSameGeometry =
      meta.vpKey === vpKey && meta.width === canvas.width && meta.height === canvas.height;
    const prevLast = strokes.length >= 2 ? strokes[strokes.length - 2].id : null;
    const isSingleAppend =
      isSameGeometry &&
      strokes.length === meta.strokeCount + 1 &&
      (meta.strokeCount === 0 || prevLast === meta.lastStrokeId);
    const isNoStrokeChange =
      isSameGeometry &&
      strokes.length === meta.strokeCount &&
      (strokes.length === 0 || strokes[strokes.length - 1].id === meta.lastStrokeId);

    if (isSingleAppend) {
      const newest = strokes[strokes.length - 1];
      const targetLayerId = newest.layerId ?? fallbackLayerId;
      const lc = getLayerCanvas(targetLayerId);
      const lCtx = lc.getContext('2d');
      if (lCtx) {
        lCtx.save();
        lCtx.setTransform(sized.dpr, 0, 0, sized.dpr, 0, 0);
        lCtx.translate(viewport.x, viewport.y);
        lCtx.scale(viewport.zoom, viewport.zoom);
        renderStroke(lCtx, newest, true);
        lCtx.restore();
      }
    } else if (!isNoStrokeChange) {
      for (const layer of layers) {
        const lc = getLayerCanvas(layer.id);
        const lCtx = lc.getContext('2d');
        if (!lCtx) continue;
        lCtx.setTransform(sized.dpr, 0, 0, sized.dpr, 0, 0);
        lCtx.clearRect(0, 0, sized.rect.width, sized.rect.height);

        const layerStrokes = strokes.filter((st) => (st.layerId ?? fallbackLayerId) === layer.id);
        if (layerStrokes.length === 0) continue;

        lCtx.save();
        lCtx.translate(viewport.x, viewport.y);
        lCtx.scale(viewport.zoom, viewport.zoom);
        for (const stroke of layerStrokes) {
          renderStroke(lCtx, stroke, true, () => {
            // Re-render once async stamp image finishes decoding after reload
            cacheMetaRef.current.strokeCount = -1;
            redrawStatic();
          });
        }
        lCtx.restore();
      }
    }

    cacheMetaRef.current = {
      strokeCount: strokes.length,
      lastStrokeId: strokes.length > 0 ? strokes[strokes.length - 1].id : null,
      vpKey,
      width: canvas.width,
      height: canvas.height,
    };

    compositeVisibleLayers();

    if (!activeStrokeRef.current) {
      const live = liveCanvasRef.current;
      const lCtx = live?.getContext('2d');
      if (live && lCtx) {
        lCtx.setTransform(1, 0, 0, 1, 0, 0);
        lCtx.clearRect(0, 0, live.width, live.height);
      }
    }
  }, [strokes, layers, viewport, syncCanvasSize, compositeVisibleLayers]);

  // Clear live canvas
  const clearLiveCanvas = useCallback(() => {
    const canvas = liveCanvasRef.current;
    if (!canvas) return;
    canvas.style.transform = '';
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }, []);

  // Flattens an active floating Ctrl+Drag selection onto its layer (1 single Undoable step!)
  const commitFloatingSelection = useCallback(
    (discardPixels = false) => {
      const fl = floatingSelectionRef.current;
      if (!fl) return;
      floatingSelectionRef.current = null;
      if (liveCanvasRef.current) {
        liveCanvasRef.current.style.transform = '';
      }

      const worldDx = fl.offsetX / viewport.zoom;
      const worldDy = fl.offsetY / viewport.zoom;
      const nextRegion = translateSelection(fl.origRegion, worldDx, worldDy);

      if (fl.hasPixels) {
        const { dpr } = canvasRectRef.current;
        const layerCanvas = layerCacheRef.current.get(fl.layerId);

        if (!discardPixels) {
          const dataUrl = fl.cutCanvas.toDataURL('image/png');
          preloadStampImage(dataUrl);

          if (layerCanvas) {
            const lCtx = layerCanvas.getContext('2d');
            if (lCtx) {
              lCtx.save();
              lCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
              lCtx.translate(viewport.x, viewport.y);
              lCtx.scale(viewport.zoom, viewport.zoom);
              lCtx.drawImage(
                fl.cutCanvas,
                fl.bounds.minX + worldDx,
                fl.bounds.minY + worldDy,
                fl.bounds.width,
                fl.bounds.height
              );
              lCtx.restore();
            }
          }
          compositeVisibleLayers();
          clearLiveCanvas();

          if (Math.abs(fl.offsetX) > 0.5 || Math.abs(fl.offsetY) > 0.5) {
            cacheMetaRef.current = {
              ...cacheMetaRef.current,
              strokeCount: useCanvasStore.getState().strokes.length + 2,
              lastStrokeId: null,
            };
            commitSelectionPixelMove(fl.origRegion, nextRegion, {
              dataUrl,
              x: fl.bounds.minX + worldDx,
              y: fl.bounds.minY + worldDy,
              width: fl.bounds.width,
              height: fl.bounds.height,
            });
          }
        } else {
          // User pressed Backspace/Delete while floating: commit ONLY the cut hole!
          clearLiveCanvas();
          compositeVisibleLayers();
          eraseSelection();
        }
      } else {
        clearLiveCanvas();
      }
    },
    [viewport, compositeVisibleLayers, clearLiveCanvas, commitSelectionPixelMove, eraseSelection]
  );

  // Redraw ONLY the single active stroke on the live canvas (used for Highlighter & Dotted)
  const redrawLiveFull = useCallback(() => {
    const canvas = liveCanvasRef.current;
    const stroke = activeStrokeRef.current;
    const sized = syncCanvasSize(canvas);
    if (!canvas || !sized || !stroke) return;

    const ctx = canvas.getContext('2d');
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

      // Hold Alt for 180ms (without Ctrl or Tab!) => launch seamless Screen Eyedropper
      // Short Alt+Tab presses cancel cleanly so Alt+Tab never triggers the eyedropper!
      if (e.key === 'Alt' && !e.ctrlKey && !e.repeat && !inInput) {
        e.preventDefault();
        if (altHoldTimerRef.current) clearTimeout(altHoldTimerRef.current);
        altHoldTimerRef.current = setTimeout(() => {
          altHoldTimerRef.current = null;
          if (!useCanvasStore.getState().eyedropperTarget) {
            useCanvasStore.getState().startEyedropper({ type: 'brush', triggeredByAlt: true });
          }
        }, 180);
      }
      if (e.key === 'Tab' || e.ctrlKey) {
        if (altHoldTimerRef.current) {
          clearTimeout(altHoldTimerRef.current);
          altHoldTimerRef.current = null;
        }
      }
      if (e.ctrlKey && e.altKey) {
        setAltPressed(false);
        setAltPreviewHex(null);
      }

      // Track clean Ctrl+Shift press (cancelled if another key like Z or A is pressed)
      if (!inInput && e.ctrlKey && e.shiftKey) {
        if (e.key === 'Control' || e.key === 'Shift') {
          ctrlShiftCleanRef.current = true;
        } else {
          ctrlShiftCleanRef.current = false;
        }
      }

      if (e.key === 'Escape') {
        setQuickBrushMenu(null);
      }

      if ((e.key === 'Delete' || e.key === 'Backspace') && !inInput) {
        if (floatingSelectionRef.current) {
          e.preventDefault();
          commitFloatingSelection(true);
          clearSelection();
          return;
        }
        const st = useCanvasStore.getState();
        if (st.selectionRegion.length > 0) {
          e.preventDefault();
          eraseSelection();
          return;
        }
        if (st.selectedIds.length > 0) {
          deleteSelected();
        }
      }

      if (e.key === 'Enter' && !inInput && floatingSelectionRef.current) {
        e.preventDefault();
        commitFloatingSelection(false);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd' && !inInput) {
        e.preventDefault();
        if (floatingSelectionRef.current) {
          commitFloatingSelection(false);
        }
        if (useCanvasStore.getState().selectionRegion.length > 0) {
          clearSelection();
          showToast('Selection cleared');
        }
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a' && !inInput) {
        e.preventDefault();
        selectAll();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
      if (e.key === 'Alt') {
        if (altHoldTimerRef.current) {
          clearTimeout(altHoldTimerRef.current);
          altHoldTimerRef.current = null;
        }
        setAltPressed(false);
        setAltPreviewHex(null);
        isAltSamplingRef.current = false;
      }
      if ((e.key === 'Control' || e.key === 'Shift') && ctrlShiftCleanRef.current) {
        ctrlShiftCleanRef.current = false;
        if (!brushResizeRef.current) {
          setQuickBrushMenu((prev) =>
            prev ? null : { x: lastCursorPosRef.current.x, y: lastCursorPosRef.current.y }
          );
        }
      }
    };

    const onWindowBlur = () => {
      if (altHoldTimerRef.current) {
        clearTimeout(altHoldTimerRef.current);
        altHoldTimerRef.current = null;
      }
      setSpacePressed(false);
      setAltPressed(false);
      setAltPreviewHex(null);
      setQuickBrushMenu(null);
      setResizingBrush(null);
      ctrlShiftCleanRef.current = false;
      isAltSamplingRef.current = false;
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
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('paste', onPaste);
    };
  }, [placeImageFile, showToast, deleteSelected, selectAll]);

  // Smooth zoom toward cursor (or Ctrl+Alt+Wheel to quickly change brush size!)
  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    if (e.ctrlKey && e.altKey) {
      const delta = e.deltaY < 0 ? 2 : -2;
      setBrushSize(Math.min(40, Math.max(1, brushSize + delta)));
      return;
    }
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
    if (quickBrushMenu) setQuickBrushMenu(null);

    // CSP Ctrl + Drag while a lasso selection is active:
    // Cuts ONCE on the first Ctrl+Drag; subsequent drags glide that SAME floating cutout
    // without ever grabbing other scribbles underneath!
    if (
      e.ctrlKey &&
      !e.altKey &&
      !e.shiftKey &&
      e.button === 0 &&
      selectionRegion.length > 0
    ) {
      e.preventDefault();
      e.stopPropagation();

      // If already floating from a previous Ctrl+Drag, keep gliding the SAME cutout!
      if (floatingSelectionRef.current) {
        selectionDragRef.current = {
          startX: e.clientX,
          startY: e.clientY,
          baseOffsetX: floatingSelectionRef.current.offsetX,
          baseOffsetY: floatingSelectionRef.current.offsetY,
        };
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        return;
      }

      const bounds = getSelectionBounds(selectionRegion);
      const staticC = staticCanvasRef.current;
      const liveC = liveCanvasRef.current;
      if (!bounds || !staticC || !liveC || bounds.width < 1 || bounds.height < 1) return;

      const { dpr } = canvasRectRef.current;
      const fallbackLayerId = layers[0]?.id ?? 'layer-1';
      const targetLayerId = activeLayerId || fallbackLayerId;
      const layerCanvas = layerCacheRef.current.get(targetLayerId);

      const cutW = Math.max(1, Math.ceil(bounds.width * viewport.zoom * dpr));
      const cutH = Math.max(1, Math.ceil(bounds.height * viewport.zoom * dpr));
      const cutCanvas = document.createElement('canvas');
      cutCanvas.width = cutW;
      cutCanvas.height = cutH;
      const cutCtx = cutCanvas.getContext('2d');
      let hasPixels = false;

      if (cutCtx && layerCanvas) {
        cutCtx.save();
        cutCtx.scale(viewport.zoom * dpr, viewport.zoom * dpr);
        cutCtx.translate(-bounds.minX, -bounds.minY);
        traceSelectionPath(cutCtx, selectionRegion);
        cutCtx.clip('evenodd');
        cutCtx.setTransform(1, 0, 0, 1, 0, 0);
        const sx = (bounds.minX * viewport.zoom + viewport.x) * dpr;
        const sy = (bounds.minY * viewport.zoom + viewport.y) * dpr;
        cutCtx.drawImage(layerCanvas, sx, sy, cutW, cutH, 0, 0, cutW, cutH);
        cutCtx.restore();

        const sampleData = cutCtx.getImageData(0, 0, cutW, cutH).data;
        for (let i = 3; i < sampleData.length; i += 16) {
          if (sampleData[i] > 5) {
            hasPixels = true;
            break;
          }
        }

        if (hasPixels) {
          const lCtx = layerCanvas.getContext('2d');
          if (lCtx) {
            lCtx.save();
            lCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
            lCtx.translate(viewport.x, viewport.y);
            lCtx.scale(viewport.zoom, viewport.zoom);
            lCtx.globalCompositeOperation = 'destination-out';
            lCtx.fillStyle = '#000000';
            traceSelectionPath(lCtx, selectionRegion);
            lCtx.fill('evenodd');
            lCtx.restore();
          }
          compositeVisibleLayers();

          clearLiveCanvas();
          const liveCtx = liveC.getContext('2d');
          if (liveCtx) {
            liveCtx.save();
            liveCtx.setTransform(1, 0, 0, 1, 0, 0);
            liveCtx.drawImage(cutCanvas, sx, sy);
            liveCtx.restore();
          }
        }
      }

      floatingSelectionRef.current = {
        origRegion: selectionRegion,
        bounds,
        cutCanvas,
        hasPixels,
        offsetX: 0,
        offsetY: 0,
        layerId: targetLayerId,
      };
      selectionDragRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        baseOffsetX: 0,
        baseOffsetY: 0,
      };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }

    // Any non-Ctrl canvas action commits a floating selection first!
    if (floatingSelectionRef.current) {
      commitFloatingSelection(false);
    }

    // CSP Ctrl+Alt + Horizontal Drag: live brush size resize right at your pen (normal cursor stays visible!)
    if (e.ctrlKey && e.altKey && e.button === 0) {
      e.preventDefault();
      e.stopPropagation();
      setAltPressed(false);
      setAltPreviewHex(null);
      const rect = canvasRectRef.current;
      const ax = e.clientX - rect.left;
      const ay = e.clientY - rect.top;
      brushResizeRef.current = {
        startX: e.clientX,
        origSize: brushSize,
        anchorX: ax,
        anchorY: ay,
      };
      setResizingBrush({ x: ax, y: ay, size: brushSize });
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }

    // CSP Hold-Alt Eyedropper (Alt without Ctrl): works identically at 1:1 exact pixel for both XP-Pen and mouse!
    if ((altPressed || e.altKey) && !e.ctrlKey) {
      e.preventDefault();
      e.stopPropagation();
      isAltSamplingRef.current = true;
      const hex = sampleSparkiePixel(e.clientX, e.clientY, staticCanvasRef.current);
      if (hex) {
        setAltPreviewHex(hex);
        setBrushColor(hex);
        navigator.clipboard?.writeText(hex).catch(() => {});
        showToast(`Picked ${getColorName(hex)} (${hex})`);
      }
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }

    if (showBrushCircle) moveBrushCursor(e.clientX, e.clientY);

    // Middle-click, Space+click, or Hand tool => Pan (GPU-translated at 144fps!)
    if (e.button === 1 || spacePressed || tool === 'hand') {
      isPanningRef.current = true;
      panOffsetRef.current = { dx: 0, dy: 0 };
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
      // Precise Eraser mode: creates a destination-out eraser stroke on the active layer!
      selectItem(null);
      const isPen = e.pointerType === 'pen';
      const initialPressure = isPen ? Math.max(0.05, e.pressure) : 0.5;
      lastPressureRef.current = initialPressure;
      activeStrokeRef.current = {
        id: `er-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        layerId: activeLayerId,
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

    if (tool === 'lasso') {
      e.preventDefault();
      selectItem(null);
      lassoShiftRef.current = e.shiftKey;
      liveLassoRef.current = [[world.x, world.y]];
      setLiveLassoPoints([[world.x, world.y]]);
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
      e.preventDefault();
      selectItem(null);
      clearLiveCanvas();
      const isPen = e.pointerType === 'pen';
      const initialPressure = isPen ? Math.max(0.05, e.pressure) : 0.5;
      lastPressureRef.current = initialPressure;

      const point: StrokePoint = [world.x, world.y, initialPressure];
      activeStrokeRef.current = {
        id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        layerId: activeLayerId,
        brush: tool,
        color: brushColor,
        size: brushSize,
        opacity: brushOpacity,
        hardness: tool === 'soft' ? brushHardness : undefined,
        clipRegion: selectionRegion.length > 0 ? selectionRegion : undefined,
        points: [point],
        isPen,
        isEraser: isTransparentColor,
      };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const rect = canvasRectRef.current;
    lastCursorPosRef.current = { x: e.clientX - rect.left, y: e.clientY - rect.top };

    if (selectionDragRef.current && floatingSelectionRef.current) {
      e.stopPropagation();
      const totalDx =
        selectionDragRef.current.baseOffsetX + (e.clientX - selectionDragRef.current.startX);
      const totalDy =
        selectionDragRef.current.baseOffsetY + (e.clientY - selectionDragRef.current.startY);
      floatingSelectionRef.current.offsetX = totalDx;
      floatingSelectionRef.current.offsetY = totalDy;

      if (floatingSelectionRef.current.hasPixels && liveCanvasRef.current) {
        liveCanvasRef.current.style.transform = `translate3d(${totalDx}px, ${totalDy}px, 0)`;
      }
      const worldDx = totalDx / viewport.zoom;
      const worldDy = totalDy / viewport.zoom;
      setSelectionRegion(
        translateSelection(floatingSelectionRef.current.origRegion, worldDx, worldDy)
      );
      return;
    }

    if (brushResizeRef.current) {
      e.stopPropagation();
      const dx = e.clientX - brushResizeRef.current.startX;
      const nextSize = Math.min(40, Math.max(1, Math.round(brushResizeRef.current.origSize + dx / 5)));
      setBrushSize(nextSize);
      setResizingBrush({
        x: brushResizeRef.current.anchorX,
        y: brushResizeRef.current.anchorY,
        size: nextSize,
      });
      return;
    }

    if (((altPressed || e.altKey) && !e.ctrlKey) || isAltSamplingRef.current) {
      const rect = containerRef.current?.getBoundingClientRect();
      if (altLoupeRef.current && rect) {
        altLoupeRef.current.style.opacity = '1';
        altLoupeRef.current.style.transform = `translate3d(${e.clientX - rect.left + 20}px, ${e.clientY - rect.top + 20}px, 0)`;
      }
      const hex = sampleSparkiePixel(e.clientX, e.clientY, staticCanvasRef.current);
      if (hex) {
        setAltPreviewHex(hex);
        if (isAltSamplingRef.current) {
          setBrushColor(hex);
        }
      }
      return;
    }

    if (showBrushCircle) moveBrushCursor(e.clientX, e.clientY);

    if (panRef.current) {
      const dx = e.clientX - panRef.current.startX;
      const dy = e.clientY - panRef.current.startY;
      panOffsetRef.current = { dx, dy };
      // Shift both static canvases on the GPU with zero CPU redraw during pan!
      if (staticCanvasRef.current) {
        staticCanvasRef.current.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
      }
      if (backStaticCanvasRef.current) {
        backStaticCanvasRef.current.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
      }
      setViewport({
        ...viewport,
        x: panRef.current.origX + dx,
        y: panRef.current.origY + dy,
      });
      return;
    }

    if (liveLassoRef.current) {
      const world = screenToWorld(e.clientX, e.clientY);
      const pts = liveLassoRef.current;
      const last = pts[pts.length - 1];
      if (!last || Math.hypot(world.x - last[0], world.y - last[1]) >= 2.5 / viewport.zoom) {
        const next: [number, number][] = [...pts, [world.x, world.y]];
        liveLassoRef.current = next;
        setLiveLassoPoints(next);
      }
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

        // Filter tiny XP-Pen nib-contact micro-jitter (< 1.25px)
        if (prev && Math.hypot(wx - prev[0], wy - prev[1]) < 1.25 / viewport.zoom) {
          continue;
        }
        let pressure = 0.5;
        if (stroke.isPen) {
          const rawP = ev.pressure > 0 ? ev.pressure : lastPressureRef.current;
          pressure = lastPressureRef.current * 0.35 + rawP * 0.65;
          lastPressureRef.current = pressure;
        }
        pts.push([wx, wy, pressure]);
      }

      if (pts.length === startIndex) return;

      // Precise Eraser / CSP 'C' Transparent Color:
      if (stroke.isEraser) {
        const canvas = staticCanvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (ctx) {
          const { dpr } = canvasRectRef.current;
          ctx.save();
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.translate(viewport.x, viewport.y);
          ctx.scale(viewport.zoom, viewport.zoom);
          if (stroke.clipRegion && stroke.clipRegion.length > 0) {
            traceSelectionPath(ctx, stroke.clipRegion);
            ctx.clip('evenodd');
          }
          ctx.globalCompositeOperation = 'destination-out';
          const op = stroke.opacity ?? 1;
          const hard = stroke.hardness ?? 0.4;

          for (let i = Math.max(1, startIndex); i < pts.length; i++) {
            if (stroke.brush === 'pencil') {
              drawPencilSegment(ctx, '#000000', stroke.size, op, stroke.isPen, pts[i - 1], pts[i], i);
            } else if (stroke.brush === 'soft') {
              if (i >= 2) {
                drawSoftBrushSegment(ctx, '#000000', stroke.size, op, hard, stroke.isPen, pts[i - 2], pts[i - 1], pts[i]);
              } else {
                drawSoftBrushSegment(ctx, '#000000', stroke.size, op, hard, stroke.isPen, pts[i - 1], pts[i]);
              }
            } else if (stroke.brush === 'fountain') {
              if (i >= 2) {
                drawBallpointSegment(ctx, '#000000', stroke.size, op, stroke.isPen, pts[i - 2], pts[i - 1], pts[i]);
              } else {
                drawBallpointSegment(ctx, '#000000', stroke.size, op, stroke.isPen, pts[i - 1], pts[i]);
              }
            } else {
              const eraseWidth =
                stroke.brush === 'highlighter' ? Math.max(12, stroke.size * 2.6) : stroke.size;
              drawEraserSegment(ctx, eraseWidth, pts[i - 1], pts[i]);
            }
          }
          ctx.restore();
        }
        return;
      }

      // O(1) instant incremental drawing for Ballpoint, Pencil & Soft Brush with smooth curve interpolation!
      if (stroke.brush === 'pencil' || stroke.brush === 'fountain' || stroke.brush === 'soft') {
        const canvas = liveCanvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (ctx) {
          const { dpr } = canvasRectRef.current;
          ctx.save();
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.translate(viewport.x, viewport.y);
          ctx.scale(viewport.zoom, viewport.zoom);
          if (stroke.clipRegion && stroke.clipRegion.length > 0) {
            traceSelectionPath(ctx, stroke.clipRegion);
            ctx.clip('evenodd');
          }
          const op = stroke.opacity ?? 1;
          const hard = stroke.hardness ?? 0.4;
          for (let i = Math.max(1, startIndex); i < pts.length; i++) {
            if (stroke.brush === 'pencil') {
              drawPencilSegment(ctx, stroke.color, stroke.size, op, stroke.isPen, pts[i - 1], pts[i], i);
            } else if (stroke.brush === 'fountain') {
              if (i >= 2) {
                drawBallpointSegment(ctx, stroke.color, stroke.size, op, stroke.isPen, pts[i - 2], pts[i - 1], pts[i]);
              } else {
                drawBallpointSegment(ctx, stroke.color, stroke.size, op, stroke.isPen, pts[i - 1], pts[i]);
              }
            } else {
              if (i >= 2) {
                drawSoftBrushSegment(ctx, stroke.color, stroke.size, op, hard, stroke.isPen, pts[i - 2], pts[i - 1], pts[i]);
              } else {
                drawSoftBrushSegment(ctx, stroke.color, stroke.size, op, hard, stroke.isPen, pts[i - 1], pts[i]);
              }
            }
          }
          ctx.restore();
        }
      } else {
        // Highlighter & Dotted: draw ONLY the 1 active stroke on liveCanvas!
        redrawLiveFull();
      }
    }
  };

  const handlePointerUp = () => {
    if (selectionDragRef.current) {
      // Keep the cutout floating so you can Ctrl+Drag it again without grabbing scribbles underneath!
      selectionDragRef.current = null;
      return;
    }

    if (brushResizeRef.current) {
      brushResizeRef.current = null;
      setResizingBrush(null);
      return;
    }
    if (isAltSamplingRef.current) {
      isAltSamplingRef.current = false;
      return;
    }
    if (panRef.current) {
      panRef.current = null;
      isPanningRef.current = false;
      // Rebuild crisp layer caches once after panning finishes
      redrawStatic();
      return;
    }
    if (liveLassoRef.current) {
      const pts = liveLassoRef.current;
      liveLassoRef.current = null;
      setLiveLassoPoints(null);
      if (pts.length >= 3) {
        applyLassoPolygon(pts, lassoShiftRef.current ? 'add' : undefined);
      }
      return;
    }

    if (marquee) setMarquee(null);
    if (isStrokeErasingRef.current) isStrokeErasingRef.current = false;

    if (activeStrokeRef.current) {
      const finished = activeStrokeRef.current;
      activeStrokeRef.current = null;
      if (finished.points.length > 1) {
        // ZERO-FLICKER SYNCHRONOUS COMMIT:
        // Blit the exact liveCanvas pixels straight into the active layer cache in the SAME frame,
        // re-composite staticCanvas, and clear liveCanvas atomically (impossible to flicker!).
        const live = liveCanvasRef.current;
        const staticC = staticCanvasRef.current;
        const fallbackLayerId = layers[0]?.id ?? 'layer-1';
        const targetLayerId = finished.layerId ?? fallbackLayerId;

        if (!finished.isEraser && live && staticC) {
          let lc = layerCacheRef.current.get(targetLayerId);
          if (!lc) {
            lc = document.createElement('canvas');
            lc.width = staticC.width;
            lc.height = staticC.height;
            layerCacheRef.current.set(targetLayerId, lc);
          }
          const lCtx = lc.getContext('2d');
          if (lCtx) {
            lCtx.setTransform(1, 0, 0, 1, 0, 0);
            lCtx.drawImage(live, 0, 0);
          }
          compositeVisibleLayers();
          clearLiveCanvas();
          // Mark cache as already up-to-date for this stroke so redrawStatic skips redundant re-render!
          cacheMetaRef.current = {
            ...cacheMetaRef.current,
            strokeCount: strokes.length + 1,
            lastStrokeId: finished.id,
          };
        }
        addStroke(finished);
      } else {
        clearLiveCanvas();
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
    const world = screenToWorld(e.clientX, e.clientY);

    // 1. Local image files dragged from Windows Explorer
    const files = Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith('image/'));
    if (files.length > 0) {
      files.forEach((file, idx) => {
        placeImageFile(file, world.x + idx * 32, world.y + idx * 32);
      });
      showToast(`Added ${files.length} image${files.length > 1 ? 's' : ''}`);
      return;
    }

    // 2. Images dragged directly from Brave / Chrome / web pages
    const html = e.dataTransfer.getData('text/html');
    const imgMatch = html?.match(/<img[^>]+src=["']([^"']+)["']/i);
    const rawUrl = imgMatch?.[1] || e.dataTransfer.getData('text/uri-list')?.split('\n')[0]?.trim();
    if (rawUrl && /^https?:\/\/|^data:image\//i.test(rawUrl)) {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, 320 / Math.max(img.width, img.height));
        const w = Math.max(140, Math.round(img.width * scale));
        const h = Math.max(110, Math.round(img.height * scale));
        addImage(rawUrl, 'web_ref.png', world.x - w / 2, world.y - h / 2, w, h);
        showToast('Dropped image from browser');
      };
      img.onerror = () => {
        showToast('Site blocked direct drag — try Right-Click → Copy Image → Ctrl+V!');
      };
      img.src = rawUrl;
    }
  };

  const gridSpacing = 24 * viewport.zoom;
  const cursorClass =
    resizingBrush
      ? 'cursor-sparkie-select'
      : altPressed
      ? 'cursor-sparkie-dropper'
      : spacePressed || tool === 'hand'
      ? 'cursor-grab active:cursor-grabbing'
      : showBrushCircle
      ? 'cursor-none'
      : tool === 'note' || tool === 'palette' || tool === 'lasso'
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
      onContextMenu={(e) => e.preventDefault()}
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
      {/* Back Ink Canvas (Drawing Layers ordered BEHIND cards) */}
      <canvas ref={backStaticCanvasRef} className="absolute inset-0 pointer-events-none z-10" />

      {/* World-Transformed Card Layer */}
      <div
        className="absolute inset-0 origin-top-left z-20"
        style={{
          transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
        }}
      >
        {items
          .filter((item) => item.visible !== false)
          .map((item) => {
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

      {/* Front Ink Canvas (Drawing Layers ordered ON TOP of cards) */}
      <canvas ref={staticCanvasRef} className="absolute inset-0 pointer-events-none z-30" />

      {/* Ultra-Low-Latency Live Active Stroke Canvas */}
      <canvas ref={liveCanvasRef} className="absolute inset-0 pointer-events-none z-30" />

      {/* CSP Unified Marching-Ants Lasso Selection Overlay (merged boolean union & subtracted holes!) */}
      {(selectionRegion.length > 0 || liveLassoPoints) && (
        <svg className="absolute inset-0 w-full h-full pointer-events-none z-40 overflow-visible">
          <g transform={`translate(${viewport.x}, ${viewport.y}) scale(${viewport.zoom})`}>
            {selectionRegion.length > 0 && (() => {
              const d = selectionToSvgPath(selectionRegion);
              return (
                <g>
                  <path
                    d={d}
                    fillRule="evenodd"
                    fill="rgba(229, 115, 153, 0.08)"
                    stroke="#FFFFFF"
                    strokeWidth={2 / viewport.zoom}
                  />
                  <path
                    d={d}
                    fillRule="evenodd"
                    fill="none"
                    stroke="#1C1C1E"
                    strokeWidth={1.5 / viewport.zoom}
                    strokeDasharray={`${5 / viewport.zoom} ${3 / viewport.zoom}`}
                    className="marching-ants"
                  />
                </g>
              );
            })()}
            {liveLassoPoints && liveLassoPoints.length > 1 && (
              <polyline
                points={liveLassoPoints.map((p) => `${p[0]},${p[1]}`).join(' ')}
                fill="rgba(229, 115, 153, 0.08)"
                stroke="var(--accent)"
                strokeWidth={1.8 / viewport.zoom}
                strokeDasharray={`${4 / viewport.zoom} ${3 / viewport.zoom}`}
              />
            )}
          </g>
        </svg>
      )}

      {/* CSP Floating Selection Launcher Bar (shows when Lasso is active or a Selection exists!) */}
      {(tool === 'lasso' || selectionRegion.length > 0) && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="fixed top-15 left-1/2 -translate-x-1/2 z-40 glass-panel rounded-2xl px-2 py-1.5 flex items-center gap-1 shadow-xl"
          style={{ background: 'var(--bg-surface)' }}
        >
          {/* Selection Mode: Replace | + Add | - Subtract */}
          {(
            [
              { id: 'replace', label: 'New', icon: <SquareDashed size={12} /> },
              { id: 'add', label: 'Add', icon: <Plus size={12} /> },
              { id: 'subtract', label: 'Sub', icon: <Minus size={12} /> },
            ] as const
          ).map((m) => {
            const active = lassoMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setLassoMode(m.id);
                  setTool('lasso');
                }}
                className="px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition-all"
                style={{
                  background: active ? 'var(--accent)' : 'transparent',
                  color: active ? '#FFFFFF' : 'var(--text-muted)',
                }}
                title={`${m.label} selection`}
              >
                {m.icon}
                <span>{m.label}</span>
              </button>
            );
          })}

          {selectionRegion.length > 0 && (
            <>
              <div className="w-px h-4 mx-1" style={{ background: 'var(--border-subtle)' }} />

              <button
                type="button"
                onClick={fillSelection}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 hover:opacity-85"
                style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                title="Fill selection with current brush color"
              >
                <PaintBucket size={12} />
                <span>Fill</span>
              </button>

              <button
                type="button"
                onClick={eraseSelection}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 hover:opacity-85"
                style={{ background: 'var(--bg-canvas)', color: 'var(--text-main)' }}
                title="Erase brush strokes inside selection (Backspace)"
              >
                <Eraser size={12} />
                <span>Erase</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  commitFloatingSelection(false);
                  clearSelection();
                  showToast('Selection cleared');
                }}
                className="p-1 rounded-lg hover:opacity-75"
                style={{ color: 'var(--text-muted)' }}
                title="Deselect (Ctrl+D)"
              >
                <X size={13} />
              </button>
            </>
          )}
        </div>
      )}

      {/* CSP-style Live Brush Resize Circle (Ctrl+Shift + Drag) */}
      {resizingBrush && (
        <div
          className="absolute pointer-events-none z-50 flex flex-col items-center gap-2 -translate-x-1/2 -translate-y-1/2"
          style={{ left: resizingBrush.x, top: resizingBrush.y }}
        >
          <div
            className="rounded-full"
            style={{
              width: Math.max(
                6,
                getBrushCursorDiameter(
                  isBrushTool(tool) ? tool : 'fountain',
                  resizingBrush.size
                ) * viewport.zoom
              ),
              height: Math.max(
                6,
                getBrushCursorDiameter(
                  isBrushTool(tool) ? tool : 'fountain',
                  resizingBrush.size
                ) * viewport.zoom
              ),
              border: '2px solid var(--accent)',
              background: 'var(--accent-soft)',
            }}
          />
          <span
            className="px-2 py-0.5 rounded-full font-mono text-[11px] font-bold text-white shadow"
            style={{ background: 'var(--accent)' }}
          >
            {resizingBrush.size}px
          </span>
        </div>
      )}

      {/* Quick Brush Switcher Popup (Tap Ctrl+Shift) */}
      {quickBrushMenu && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute z-50 glass-panel rounded-2xl p-1.5 flex items-center gap-1 shadow-2xl -translate-x-1/2 -translate-y-1/2"
          style={{
            left: Math.min(Math.max(quickBrushMenu.x, 150), canvasRectRef.current.width - 150),
            top: Math.min(Math.max(quickBrushMenu.y, 60), canvasRectRef.current.height - 80),
            background: 'var(--bg-surface)',
          }}
        >
          {(
            [
              { id: 'fountain', label: 'Ballpoint' },
              { id: 'pencil', label: 'Pencil' },
              { id: 'soft', label: 'Soft' },
              { id: 'highlighter', label: 'Highlight' },
              { id: 'dotted', label: 'Dotted' },
              { id: 'eraser', label: 'Eraser' },
            ] as const
          ).map((b) => {
            const active = tool === b.id;
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => {
                  setTool(b.id);
                  setQuickBrushMenu(null);
                }}
                className="px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-all"
                style={{
                  background: active ? 'var(--accent)' : 'transparent',
                  color: active ? '#FFFFFF' : 'var(--text-main)',
                }}
              >
                {b.label}
              </button>
            );
          })}
        </div>
      )}

      {/* CSP-style Hold-Alt Live Eyedropper Chip */}
      {altPressed && (
        <div
          ref={altLoupeRef}
          className="absolute top-0 left-0 z-50 pointer-events-none flex items-center gap-2 px-2.5 py-1.5 rounded-xl shadow-2xl border"
          style={{
            opacity: altPreviewHex ? 1 : 0,
            willChange: 'transform',
            background: 'rgba(28, 28, 30, 0.92)',
            borderColor: 'rgba(255,255,255,0.2)',
            color: '#FFFFFF',
          }}
        >
          <div className="w-7 h-7 rounded-lg overflow-hidden border border-white/40 flex flex-col shrink-0">
            <span className="flex-1 w-full" style={{ background: altPreviewHex ?? brushColor }} />
            <span className="h-2.5 w-full" style={{ background: brushColor }} />
          </div>
          <div className="leading-tight">
            <div className="text-[11px] font-bold whitespace-nowrap">
              {altPreviewHex ? getColorName(altPreviewHex) : 'Hold Alt + Tap'}
            </div>
            <div className="font-mono text-[10px] opacity-80">{altPreviewHex ?? '#......'}</div>
          </div>
        </div>
      )}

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
