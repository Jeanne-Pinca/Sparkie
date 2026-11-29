import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Eraser, Minus, PaintBucket, Plus, SquareDashed, Trash2, X } from 'lucide-react';
import { useCanvasStore } from '../store/useCanvasStore';
import { FrameCard } from './FrameCard';
import { ImageCard } from './ImageCard';
import { NoteCard } from './NoteCard';
import { PaletteCard } from './PaletteCard';
import { SwatchCard } from './SwatchCard';
import { TextCard } from './TextCard';
import {
  drawBallpointSegment,
  drawDenseSketchSegment,
  drawEraserSegment,
  drawOilBrushSegment,
  drawPencilSegment,
  drawSoftBrushSegment,
  getBrushCursorDiameter,
  hitTestStroke,
  mixOilPaintColor,
  preloadStampImage,
  registerStampCanvas,
  renderStroke,
} from '../utils/strokes';
import {
  combineSelection,
  getSelectionBounds,
  selectionToSvgPath,
  traceSelectionPath,
  translateSelection,
} from '../utils/selection';
import { sampleSparkiePixel } from '../utils/canvasSampler';
import { getColorName } from '../utils/colorNames';
import { buildFlattenedLayerTree, parseNodeKey } from '../utils/layerTree';
import {
  createLiquifySession,
  stepLiquifySession,
  type LiquifySession,
} from '../utils/liquify';
import { parseSparkieProject } from '../utils/sparkieFile';
import { generateBoardThumbnail } from '../utils/thumbnail';
import { runFloodFill } from '../utils/floodFill';
import {
  cutoutImageRegion,
  magicRemoveBgFromImage,
  smoothRegionToSvgPath,
} from '../utils/imageTools';
import type { BrushType, CanvasItem, ImageItem, LassoMode, SelectionRegion, StrokeItem, StrokePoint } from '../types/canvas';

const BRUSH_TOOLS: BrushType[] = [
  'fountain',
  'pencil',
  'denseSketch',
  'soft',
  'oil',
  'highlighter',
  'dotted',
];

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
  // Dedicated pure-alpha offscreen mask for live Soft Brush strokes (eliminates 8-bit premultiplied rainbow rings immediately!)
  const liveSoftMaskRef = useRef<HTMLCanvasElement | null>(null);
  // Dedicated unmasked scratch canvas for real-time Alpha Lock live preview across all brushes
  const liveAlphaScratchRef = useRef<HTMLCanvasElement | null>(null);
  // CSP-style Per-Layer Pixel Cache + O(1) Undo/Redo Bitmap Ring Buffer
  const layerCacheRef = useRef<Map<string, HTMLCanvasElement>>(new Map());
  const layerDomRefs = useRef<Map<string, HTMLCanvasElement>>(new Map());
  const layerSigRef = useRef<Map<string, string>>(new Map());
  const layerUndoCacheRef = useRef<Map<string, HTMLCanvasElement>>(new Map());
  const liquifyRef = useRef<{
    layerId: string;
    session: LiquifySession;
    lastPx: number;
    lastPy: number;
    pendingPx: number;
    pendingPy: number;
    pendingPressure: number;
    rafId: number | null;
    dirtyMinX: number;
    dirtyMinY: number;
    dirtyMaxX: number;
    dirtyMaxY: number;
    moved: boolean;
  } | null>(null);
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
  const folders = useCanvasStore((s) => s.folders);
  const activeLayerId = useCanvasStore((s) => s.activeLayerId);
  const tool = useCanvasStore((s) => s.tool);
  const brushColor = useCanvasStore((s) => s.brushColor);
  const secondaryColor = useCanvasStore((s) => s.secondaryColor);
  const brushSize = useCanvasStore((s) => s.brushSize);
  const brushOpacity = useCanvasStore((s) => s.brushOpacity);
  const brushDensity = useCanvasStore((s) => s.brushDensity);
  const brushHardness = useCanvasStore((s) => s.brushHardness);
  const brushTexture = useCanvasStore((s) => s.brushTexture);
  const oilPaintAmount = useCanvasStore((s) => s.oilPaintAmount);
  const oilColorStretch = useCanvasStore((s) => s.oilColorStretch);
  const subColorMix = useCanvasStore((s) => s.subColorMix);
  const isTransparentColor = useCanvasStore((s) => s.isTransparentColor);
  const eraserMode = useCanvasStore((s) => s.eraserMode);
  const lassoMode = useCanvasStore((s) => s.lassoMode);
  const liquifyMode = useCanvasStore((s) => s.liquifyMode);
  const liquifySize = useCanvasStore((s) => s.liquifySize);
  const liquifyStrength = useCanvasStore((s) => s.liquifyStrength);
  const liquifyOpacity = useCanvasStore((s) => s.liquifyOpacity);
  const bucketTolerance = useCanvasStore((s) => s.bucketTolerance);
  const bucketReferOtherLayers = useCanvasStore((s) => s.bucketReferOtherLayers);
  const bucketExpand = useCanvasStore((s) => s.bucketExpand);
  const cutoutMode = useCanvasStore((s) => s.cutoutMode);
  const cutoutFeather = useCanvasStore((s) => s.cutoutFeather);
  const cutoutTolerance = useCanvasStore((s) => s.cutoutTolerance);
  const cutoutStabilization = useCanvasStore((s) => s.cutoutStabilization);
  const cutoutSmoothness = useCanvasStore((s) => s.cutoutSmoothness);
  const setCutoutSmoothness = useCanvasStore((s) => s.setCutoutSmoothness);
  const cutoutStickerBorder = useCanvasStore((s) => s.cutoutStickerBorder);
  const symmetryAxis = useCanvasStore((s) => s.symmetryAxis);
  const symmetryPos = useCanvasStore((s) => s.symmetryPos);
  const canvasFlippedX = useCanvasStore((s) => s.canvasFlippedX);
  const canvasRotation = useCanvasStore((s) => s.canvasRotation);
  const selectionRegion = useCanvasStore((s) => s.selectionRegion);
  const stabilization = useCanvasStore((s) => s.stabilization);
  const showDotGrid = useCanvasStore((s) => s.showDotGrid);
  const showBrushCursorSetting = useCanvasStore((s) => s.showBrushCursor);
  const brushCursorStyle = useCanvasStore((s) => s.brushCursorStyle);
  const showToolIconCursor = useCanvasStore((s) => s.showToolIconCursor);
  const eyedropperTarget = useCanvasStore((s) => s.eyedropperTarget);
  const viewport = useCanvasStore((s) => s.viewport);

  const setViewport = useCanvasStore((s) => s.setViewport);
  const selectItem = useCanvasStore((s) => s.selectItem);
  const selectedIds = useCanvasStore((s) => s.selectedIds);
  const selectedStrokeIds = useCanvasStore((s) => s.selectedStrokeIds);
  const setSelectedIds = useCanvasStore((s) => s.setSelectedIds);
  const setSelectedStrokeIds = useCanvasStore((s) => s.setSelectedStrokeIds);
  const moveStrokes = useCanvasStore((s) => s.moveStrokes);
  const deleteSelectedStrokes = useCanvasStore((s) => s.deleteSelectedStrokes);
  const pushHistory = useCanvasStore((s) => s.pushHistory);
  const selectAll = useCanvasStore((s) => s.selectAll);
  const deleteItem = useCanvasStore((s) => s.deleteItem);
  const deleteSelected = useCanvasStore((s) => s.deleteSelected);
  const addImage = useCanvasStore((s) => s.addImage);
  const updateItem = useCanvasStore((s) => s.updateItem);
  const setLoadingMessage = useCanvasStore((s) => s.setLoadingMessage);
  const addNote = useCanvasStore((s) => s.addNote);
  const addText = useCanvasStore((s) => s.addText);
  const addPalette = useCanvasStore((s) => s.addPalette);
  const addFrame = useCanvasStore((s) => s.addFrame);
  const addStroke = useCanvasStore((s) => s.addStroke);
  const deleteStroke = useCanvasStore((s) => s.deleteStroke);
  const setBrushColor = useCanvasStore((s) => s.setBrushColor);
  const setBrushSize = useCanvasStore((s) => s.setBrushSize);
  const setTool = useCanvasStore((s) => s.setTool);
  const setLassoMode = useCanvasStore((s) => s.setLassoMode);
  const toggleCanvasFlip = useCanvasStore((s) => s.toggleCanvasFlip);
  const setCanvasRotation = useCanvasStore((s) => s.setCanvasRotation);
  const resetCanvasRotation = useCanvasStore((s) => s.resetCanvasRotation);
  const setSymmetryPos = useCanvasStore((s) => s.setSymmetryPos);
  const commitLiquifyRegion = useCanvasStore((s) => s.commitLiquifyRegion);
  const patchStrokeStampUrl = useCanvasStore((s) => s.patchStrokeStampUrl);
  const applyLassoPolygon = useCanvasStore((s) => s.applyLassoPolygon);
  const setSelectionRegion = useCanvasStore((s) => s.setSelectionRegion);
  const importSparkieProject = useCanvasStore((s) => s.importSparkieProject);
  const setBoardThumbnail = useCanvasStore((s) => s.setBoardThumbnail);
  const commitSelectionPixelMove = useCanvasStore((s) => s.commitSelectionPixelMove);
  const clearSelection = useCanvasStore((s) => s.clearSelection);
  const fillSelection = useCanvasStore((s) => s.fillSelection);
  const eraseSelection = useCanvasStore((s) => s.eraseSelection);
  const clearActiveLayer = useCanvasStore((s) => s.clearActiveLayer);
  const showToast = useCanvasStore((s) => s.showToast);

  const [spacePressed, setSpacePressed] = useState(false);
  const [rPressed, setRPressed] = useState(false);
  const [altPressed, setAltPressed] = useState(false);
  const rotateCanvasRef = useRef<{ startAngle: number; origRot: number } | null>(null);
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
  const brushResizeRef = useRef<{
    startX: number;
    startY: number;
    origSize: number;
    anchorX: number;
    anchorY: number;
  } | null>(null);
  const ctrlShiftCleanRef = useRef(false);
  const altHoldTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [selectionListOpen, setSelectionListOpen] = useState(false);
  const [hoveredPreviewItemId, setHoveredPreviewItemId] = useState<string | null>(null);
  const [hoveredPreviewStrokeId, setHoveredPreviewStrokeId] = useState<string | null>(null);
  const [marquee, setMarquee] = useState<{
    startX: number;
    startY: number;
    currX: number;
    currY: number;
  } | null>(null);
  const [frameDraw, setFrameDraw] = useState<{
    startX: number;
    startY: number;
    currX: number;
    currY: number;
  } | null>(null);
  const frameDrawRef = useRef<{
    startX: number;
    startY: number;
    currX: number;
    currY: number;
  } | null>(null);

  interface TransformSession {
    layerId: string;
    sourceCanvas: HTMLCanvasElement;
    cutRegion: SelectionRegion;
    origCx: number;
    origCy: number;
    origW: number;
    origH: number;
    cx: number;
    cy: number;
    width: number;
    height: number;
    rotation: number;
    flipX: boolean;
    flipY: boolean;
  }
  const [transformSession, setTransformSession] = useState<TransformSession | null>(null);
  const [transformPromptOpen, setTransformPromptOpen] = useState(false);
  const transformSessionRef = useRef<TransformSession | null>(null);

  // On-Canvas Dedicated Image Cutout Tool state (boolean Lasso region: New / + Add / - Subtract!)
  const [cutoutOp, setCutoutOp] = useState<LassoMode>('replace');
  const [cutoutDraft, setCutoutDraft] = useState<{
    imageId: string;
    /** Completed boolean MultiPolygon region in world coordinates (supports +Add, -Sub, and holes!) */
    region: SelectionRegion;
    /** Undo stack for Add/Subtract steps inside the current cutout session */
    history: SelectionRegion[];
    /** Live stroke points currently being traced */
    points: [number, number][];
    /** Operation being applied by the currently-active live stroke */
    activeOp: LassoMode;
    closed: boolean;
    hoverPt: [number, number] | null;
    /** When re-editing an existing cutout sticker, stores its previous src/size so Cancel restores cleanly */
    editingBackup?: { src: string; width: number; height: number; flippedX?: boolean };
  } | null>(null);
  const cutoutDraftRef = useRef<{
    imageId: string;
    region: SelectionRegion;
    history: SelectionRegion[];
    points: [number, number][];
    activeOp: LassoMode;
    closed: boolean;
    hoverPt: [number, number] | null;
    editingBackup?: { src: string; width: number; height: number; flippedX?: boolean };
  } | null>(null);
  const cutoutDrawingRef = useRef(false);
  const transformDragRef = useRef<{
    mode: 'move' | 'rotate' | 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'e' | 'w';
    startWorldX: number;
    startWorldY: number;
    startAngle: number;
    orig: TransformSession;
  } | null>(null);

  const panRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const isPanningRef = useRef(false);
  const isZoomingRef = useRef(false);
  const zoomBaseViewportRef = useRef<{ x: number; y: number; zoom: number } | null>(null);
  const zoomDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const panOffsetRef = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const activeStrokeRef = useRef<StrokeItem | null>(null);
  const isStrokeErasingRef = useRef(false);
  const lastPressureRef = useRef<number>(0.5);
  const oilMixRef = useRef<{
    pixels: Uint8ClampedArray;
    width: number;
    height: number;
    carry: [number, number, number] | null;
  } | null>(null);
  const canvasRectRef = useRef<{
    left: number;
    top: number;
    width: number;
    height: number;
    dpr: number;
    offsetX: number;
    offsetY: number;
    overscanW: number;
    overscanH: number;
  }>({
    left: 0,
    top: 0,
    width: 1200,
    height: 800,
    dpr: window.devicePixelRatio || 1,
    offsetX: 480,
    offsetY: 320,
    overscanW: 2160,
    overscanH: 1440,
  });

  const showBrushCircle =
    showBrushCursorSetting &&
    brushCursorStyle !== 'crosshair' &&
    brushCursorStyle !== 'arrow' &&
    !spacePressed &&
    !altPressed &&
    !resizingBrush &&
    !eyedropperTarget &&
    (isBrushTool(tool) || tool === 'eraser' || tool === 'liquify');
  const circleDiameterPx = showBrushCircle
    ? tool === 'liquify'
      ? Math.max(12, liquifySize * viewport.zoom)
      : Math.max(6, getBrushCursorDiameter(tool as BrushType | 'eraser', brushSize) * viewport.zoom)
    : 0;

  const screenToWorld = useCallback(
    (clientX: number, clientY: number) => {
      const { left, top, width, height } = canvasRectRef.current;
      let sx = clientX - left;
      let sy = clientY - top;
      // Inverse of visual stage transform: scaleX(-1) * rotate(canvasRotation) around stage center!
      const cx = width / 2;
      const cy = height / 2;
      let dx = sx - cx;
      let dy = sy - cy;
      if (canvasFlippedX) dx = -dx;
      if (canvasRotation !== 0) {
        const rad = (-canvasRotation * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        const rx = dx * cos - dy * sin;
        const ry = dx * sin + dy * cos;
        dx = rx;
        dy = ry;
      }
      sx = cx + dx;
      sy = cy + dy;
      return {
        x: (sx - viewport.x) / viewport.zoom,
        y: (sy - viewport.y) / viewport.zoom,
      };
    },
    [viewport, canvasFlippedX, canvasRotation]
  );

  const syncCanvasSize = useCallback((canvas: HTMLCanvasElement | null) => {
    const container = containerRef.current;
    if (!canvas || !container) return null;
    const rect = container.getBoundingClientRect();
    // Never wipe/resize canvases to 0x0 when the canvas tab is hidden!
    if (rect.width < 10 || rect.height < 10) return null;
    const dpr = window.devicePixelRatio || 1;
    // 1.8x Overscan buffer: pre-renders 40% margin on all sides so dragging never cuts off strokes!
    const offsetX = Math.round(rect.width * 0.4);
    const offsetY = Math.round(rect.height * 0.4);
    const overscanW = Math.round(rect.width * 1.8);
    const overscanH = Math.round(rect.height * 1.8);
    canvasRectRef.current = {
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
      dpr,
      offsetX,
      offsetY,
      overscanW,
      overscanH,
    };
    const targetW = Math.round(overscanW * dpr);
    const targetH = Math.round(overscanH * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
      canvas.style.width = `${overscanW}px`;
      canvas.style.height = `${overscanH}px`;
      canvas.style.left = `-${offsetX}px`;
      canvas.style.top = `-${offsetY}px`;
    }
    return { rect, dpr, offsetX, offsetY, overscanW, overscanH };
  }, []);

  // Flattened CSP tree sorted bottom-to-top for true arbitrary interleaving of sketch layers & board items!
  const flattenedRenderTree = useMemo(
    () =>
      buildFlattenedLayerTree(layers, folders, items, false).sort(
        (a, b) => a.effectiveZ - b.effectiveZ
      ),
    [layers, folders, items]
  );

  const renderGroups = useMemo(() => {
    type Group =
      | { kind: 'layer'; layerId: string; z: number; opacity: number; blendMode: string }
      | { kind: 'items'; key: string; z: number; items: CanvasItem[] };
    const groups: Group[] = [];
    for (const row of flattenedRenderTree) {
      if (!row.effectiveVisible || row.effectiveOpacity <= 0) continue;
      if (row.kind === 'layer') {
        const bm = (row.data as { blendMode?: string }).blendMode ?? 'normal';
        groups.push({
          kind: 'layer',
          layerId: row.id,
          z: row.effectiveZ,
          opacity: row.effectiveOpacity,
          blendMode: bm === 'lighter' ? 'plus-lighter' : bm,
        });
      } else if (row.kind === 'item') {
        const prev = groups[groups.length - 1];
        if (prev && prev.kind === 'items') {
          prev.items.push(row.data as CanvasItem);
          prev.z = Math.max(prev.z, row.effectiveZ);
        } else {
          groups.push({
            kind: 'items',
            key: `items-run-${row.id}`,
            z: row.effectiveZ,
            items: [row.data as CanvasItem],
          });
        }
      }
    }
    return groups;
  }, [flattenedRenderTree]);

  const activeLayerRow = useMemo(
    () => flattenedRenderTree.find((r) => r.kind === 'layer' && r.id === activeLayerId) ?? null,
    [flattenedRenderTree, activeLayerId]
  );

  // Composite cached layer bitmaps directly onto each visible sketch layer's DOM canvas
  // AND onto staticCanvasRef (hidden composite used by Alt eyedropper sampler)
  const compositeVisibleLayers = useCallback(() => {
    const front = staticCanvasRef.current;
    if (!front) return;
    const fCtx = front.getContext('2d');
    if (!fCtx) return;

    fCtx.setTransform(1, 0, 0, 1, 0, 0);
    fCtx.clearRect(0, 0, front.width, front.height);

    let lastBaseLayerCache: HTMLCanvasElement | null = null;
    for (const row of flattenedRenderTree) {
      if (row.kind !== 'layer') continue;
      const layerData = row.data as {
        blendMode?: string;
        clippedToBelow?: boolean;
      };
      const domCanvas = layerDomRefs.current.get(row.id);
      const lc = layerCacheRef.current.get(row.id);
      if (domCanvas) {
        if (domCanvas.width !== front.width || domCanvas.height !== front.height) {
          domCanvas.width = front.width;
          domCanvas.height = front.height;
          domCanvas.style.width = front.style.width;
          domCanvas.style.height = front.style.height;
        }
        domCanvas.style.left = front.style.left;
        domCanvas.style.top = front.style.top;
        const dCtx = domCanvas.getContext('2d');
        if (dCtx) {
          dCtx.setTransform(1, 0, 0, 1, 0, 0);
          dCtx.clearRect(0, 0, domCanvas.width, domCanvas.height);
          if (row.effectiveVisible && row.effectiveOpacity > 0 && lc) {
            dCtx.save();
            dCtx.globalAlpha = row.effectiveOpacity;
            dCtx.drawImage(lc, 0, 0);
            if (layerData.clippedToBelow && lastBaseLayerCache) {
              dCtx.globalAlpha = 1;
              dCtx.globalCompositeOperation = 'destination-in';
              dCtx.drawImage(lastBaseLayerCache, 0, 0);
            }
            dCtx.restore();
          }
        }
        // Atomic double-buffer swap: reset GPU transform at the exact microtask new content is blitted!
        domCanvas.style.transform = '';
      }

      if (!row.effectiveVisible || row.effectiveOpacity <= 0 || !lc) continue;
      fCtx.save();
      fCtx.setTransform(1, 0, 0, 1, 0, 0);
      fCtx.globalAlpha = row.effectiveOpacity;
      const bm = layerData.blendMode ?? 'normal';
      fCtx.globalCompositeOperation =
        bm === 'normal' ? 'source-over' : (bm as GlobalCompositeOperation);
      fCtx.drawImage(domCanvas ?? lc, 0, 0);
      fCtx.restore();

      if (!layerData.clippedToBelow) {
        lastBaseLayerCache = lc;
      }
    }
  }, [flattenedRenderTree]);

  // CSP-style Per-Layer Pixel-Cached Static Renderer:
  // - Skips heavy rebuilds while actively panning (GPU translate3d handles 144fps pan!)
  // - On normal pen lift: already blitted synchronously from liveCanvas (0ms, 0 flicker!)
  // - On layer opacity/visibility change: zero stroke redraws, just re-composites cached layer bitmaps!
  // - On zoom/pan-end/undo/resize: cleanly rebuilds the pixel caches at crisp resolution.
  const redrawStatic = useCallback(() => {
    if (isPanningRef.current || isZoomingRef.current) return;

    const canvas = staticCanvasRef.current;
    const sized = syncCanvasSize(canvas);
    if (!canvas || !sized) return;
    syncCanvasSize(backStaticCanvasRef.current);
    syncCanvasSize(liveCanvasRef.current);

    // Keep active GPU transforms in place until compositeVisibleLayers blits the new bitmaps atomically!
    panOffsetRef.current = { dx: 0, dy: 0 };
    zoomBaseViewportRef.current = { x: viewport.x, y: viewport.y, zoom: viewport.zoom };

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

    const saveUndoSnapshot = (layerId: string, sig: string, srcCanvas: HTMLCanvasElement) => {
      const snapKey = `${vpKey}|${layerId}|${sig}`;
      if (layerUndoCacheRef.current.has(snapKey)) return;
      if (layerUndoCacheRef.current.size >= 14) {
        const oldest = layerUndoCacheRef.current.keys().next().value;
        if (oldest) layerUndoCacheRef.current.delete(oldest);
      }
      const copy = document.createElement('canvas');
      copy.width = srcCanvas.width;
      copy.height = srcCanvas.height;
      const cCtx = copy.getContext('2d');
      if (cCtx) cCtx.drawImage(srcCanvas, 0, 0);
      layerUndoCacheRef.current.set(snapKey, copy);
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

    const frameMap = new Map<string, { x: number; y: number; width: number; height: number; rotation?: number }>();
    for (const it of items) {
      if (it.type === 'frame') {
        frameMap.set(it.id, { x: it.x, y: it.y, width: it.width, height: it.height, rotation: it.rotation });
      }
    }
    const getLayerFrame = (layerId: string) => {
      const l = layers.find((ly) => ly.id === layerId);
      return l?.frameId ? frameMap.get(l.frameId) ?? null : null;
    };

    if (isSingleAppend) {
      const newest = strokes[strokes.length - 1];
      const targetLayerId = newest.layerId ?? fallbackLayerId;
      const lc = getLayerCanvas(targetLayerId);
      // Save pre-stroke bitmap snapshot so Ctrl+Z is an instant 0.2ms O(1) blit!
      const prevSig = layerSigRef.current.get(targetLayerId) ?? '0:';
      saveUndoSnapshot(targetLayerId, prevSig, lc);

      const traceFrameClip = (c: CanvasRenderingContext2D, f: { x: number; y: number; width: number; height: number; rotation?: number }) => {
        if (f.rotation) {
          c.save();
          c.translate(f.x + f.width / 2, f.y + f.height / 2);
          c.rotate((f.rotation * Math.PI) / 180);
          c.beginPath();
          c.rect(-f.width / 2, -f.height / 2, f.width, f.height);
          c.restore();
        } else {
          c.beginPath();
          c.rect(f.x, f.y, f.width, f.height);
        }
        c.clip();
      };

      const clipFrame = getLayerFrame(targetLayerId);
      const lCtx = lc.getContext('2d');
      if (lCtx) {
        lCtx.save();
        lCtx.setTransform(sized.dpr, 0, 0, sized.dpr, 0, 0);
        lCtx.translate(viewport.x + sized.offsetX, viewport.y + sized.offsetY);
        lCtx.scale(viewport.zoom, viewport.zoom);
        if (clipFrame) traceFrameClip(lCtx, clipFrame);
        renderStroke(lCtx, newest, true);
        lCtx.restore();
      }
      const layerStrokes = strokes.filter((st) => (st.layerId ?? fallbackLayerId) === targetLayerId);
      const fTag = clipFrame ? `|F:${clipFrame.x},${clipFrame.y},${clipFrame.width},${clipFrame.height},${clipFrame.rotation ?? 0}` : '';
      const nextSig = `${layerStrokes.length}:${newest.id}${fTag}`;
      layerSigRef.current.set(targetLayerId, nextSig);
      saveUndoSnapshot(targetLayerId, nextSig, lc);
    } else if (!isNoStrokeChange || frameMap.size > 0) {
      if (!isSameGeometry) {
        layerSigRef.current.clear();
        layerUndoCacheRef.current.clear();
      }

      for (const layer of layers) {
        const layerStrokes = strokes.filter((st) => (st.layerId ?? fallbackLayerId) === layer.id);
        const clipFrame = layer.frameId ? frameMap.get(layer.frameId) ?? null : null;
        const fTag = clipFrame ? `|F:${clipFrame.x},${clipFrame.y},${clipFrame.width},${clipFrame.height},${clipFrame.rotation ?? 0}` : '';
        const sig = `${layerStrokes.length}:${layerStrokes.length > 0 ? layerStrokes[layerStrokes.length - 1].id : ''}${fTag}`;

        // Skip layers that didn't change on Undo/Redo or unrelated Frame edits!
        if (isSameGeometry && layerSigRef.current.get(layer.id) === sig) {
          continue;
        }

        const lc = getLayerCanvas(layer.id);
        const lCtx = lc.getContext('2d');
        if (!lCtx) continue;

        // Instant O(1) Undo/Redo restore from bitmap snapshot cache!
        const cachedSnap = layerUndoCacheRef.current.get(`${vpKey}|${layer.id}|${sig}`);
        if (cachedSnap && cachedSnap.width === lc.width && cachedSnap.height === lc.height) {
          lCtx.setTransform(1, 0, 0, 1, 0, 0);
          lCtx.clearRect(0, 0, lc.width, lc.height);
          lCtx.drawImage(cachedSnap, 0, 0);
          layerSigRef.current.set(layer.id, sig);
          continue;
        }

        lCtx.setTransform(sized.dpr, 0, 0, sized.dpr, 0, 0);
        lCtx.clearRect(0, 0, sized.overscanW, sized.overscanH);

        if (layerStrokes.length > 0) {
          lCtx.save();
          lCtx.translate(viewport.x + sized.offsetX, viewport.y + sized.offsetY);
          lCtx.scale(viewport.zoom, viewport.zoom);
          if (clipFrame) {
            if (clipFrame.rotation) {
              lCtx.save();
              lCtx.translate(clipFrame.x + clipFrame.width / 2, clipFrame.y + clipFrame.height / 2);
              lCtx.rotate((clipFrame.rotation * Math.PI) / 180);
              lCtx.beginPath();
              lCtx.rect(-clipFrame.width / 2, -clipFrame.height / 2, clipFrame.width, clipFrame.height);
              lCtx.restore();
            } else {
              lCtx.beginPath();
              lCtx.rect(clipFrame.x, clipFrame.y, clipFrame.width, clipFrame.height);
            }
            lCtx.clip();
          }
          for (const stroke of layerStrokes) {
            renderStroke(lCtx, stroke, true, () => {
              cacheMetaRef.current.strokeCount = -1;
              layerSigRef.current.delete(layer.id);
              redrawStaticRef.current();
            });
          }
          lCtx.restore();
        }
        layerSigRef.current.set(layer.id, sig);
        saveUndoSnapshot(layer.id, sig, lc);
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
  }, [strokes, layers, items, viewport, syncCanvasSize, compositeVisibleLayers]);

  // Keep canvas crisp whenever workspace docks resize or Tab toggles Zen Mode
  // Always keep a ref to the latest redrawStatic (with latest viewport) for debounced GPU zoom settle
  const redrawStaticRef = useRef(redrawStatic);
  redrawStaticRef.current = redrawStatic;

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      redrawStatic();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [redrawStatic]);

  // Clear live canvas (and soft brush pure-alpha mask)
  const clearLiveCanvas = useCallback(() => {
    const canvas = liveCanvasRef.current;
    if (canvas) {
      canvas.style.transform = '';
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
    const mask = liveSoftMaskRef.current;
    if (mask) {
      const mCtx = mask.getContext('2d');
      if (mCtx) {
        mCtx.setTransform(1, 0, 0, 1, 0, 0);
        mCtx.clearRect(0, 0, mask.width, mask.height);
      }
    }
    const alphaScratch = liveAlphaScratchRef.current;
    if (alphaScratch) {
      const aCtx = alphaScratch.getContext('2d');
      if (aCtx) {
        aCtx.setTransform(1, 0, 0, 1, 0, 0);
        aCtx.clearRect(0, 0, alphaScratch.width, alphaScratch.height);
      }
    }
  }, []);

  // --- CSP-STYLE FREE TRANSFORM ENGINE (Move, Scale, Rotate, Flip on Selection or Whole Layer) ---
  const renderTransformLive = useCallback(
    (sess: TransformSession) => {
      const live = liveCanvasRef.current;
      const lCtx = live?.getContext('2d');
      if (!live || !lCtx) return;
      const { dpr, offsetX, offsetY } = canvasRectRef.current;

      // Also keep the original cut area temporarily erased on the visible layer DOM canvas
      const domC = layerDomRefs.current.get(sess.layerId);
      const cachedC = layerCacheRef.current.get(sess.layerId);
      if (domC && cachedC) {
        const dCtx = domC.getContext('2d');
        if (dCtx) {
          dCtx.save();
          dCtx.setTransform(1, 0, 0, 1, 0, 0);
          dCtx.clearRect(0, 0, domC.width, domC.height);
          dCtx.drawImage(cachedC, 0, 0);
          dCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
          dCtx.translate(viewport.x + offsetX, viewport.y + offsetY);
          dCtx.scale(viewport.zoom, viewport.zoom);
          dCtx.globalCompositeOperation = 'destination-out';
          traceSelectionPath(dCtx, sess.cutRegion);
          dCtx.fill('evenodd');
          dCtx.restore();
        }
      }

      lCtx.save();
      lCtx.setTransform(1, 0, 0, 1, 0, 0);
      lCtx.clearRect(0, 0, live.width, live.height);
      lCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      lCtx.translate(viewport.x + offsetX, viewport.y + offsetY);
      lCtx.scale(viewport.zoom, viewport.zoom);

      const layerObj = layers.find((l) => l.id === sess.layerId);
      if (layerObj?.frameId) {
        const frame = items.find((it) => it.id === layerObj.frameId && it.type === 'frame');
        if (frame) {
          lCtx.beginPath();
          lCtx.rect(frame.x, frame.y, frame.width, frame.height);
          lCtx.clip();
        }
      }

      lCtx.translate(sess.cx, sess.cy);
      lCtx.rotate(sess.rotation);
      lCtx.scale(sess.flipX ? -1 : 1, sess.flipY ? -1 : 1);
      lCtx.imageSmoothingEnabled = true;
      lCtx.imageSmoothingQuality = 'high';
      lCtx.drawImage(
        sess.sourceCanvas,
        -sess.width / 2,
        -sess.height / 2,
        sess.width,
        sess.height
      );
      lCtx.restore();
    },
    [viewport, layers, items]
  );

  const cancelTransformSession = useCallback(() => {
    transformDragRef.current = null;
    transformSessionRef.current = null;
    setTransformSession(null);
    setTransformPromptOpen(false);
    clearLiveCanvas();
    compositeVisibleLayers();
    if (useCanvasStore.getState().tool === 'transform') {
      setTool('select');
    }
  }, [clearLiveCanvas, compositeVisibleLayers, setTool]);

  const commitTransformSession = useCallback(() => {
    const sess = transformSessionRef.current;
    if (!sess) return;
    transformDragRef.current = null;
    transformSessionRef.current = null;
    setTransformSession(null);
    setTransformPromptOpen(false);

    const { dpr } = canvasRectRef.current;
    const hw = sess.width / 2;
    const hh = sess.height / 2;
    const cos = Math.cos(sess.rotation);
    const sin = Math.sin(sess.rotation);
    const corners = [
      [-hw, -hh],
      [hw, -hh],
      [hw, hh],
      [-hw, hh],
    ].map(([lx, ly]) => [sess.cx + lx * cos - ly * sin, sess.cy + lx * sin + ly * cos]);

    const minX = Math.min(...corners.map((c) => c[0]));
    const maxX = Math.max(...corners.map((c) => c[0]));
    const minY = Math.min(...corners.map((c) => c[1]));
    const maxY = Math.max(...corners.map((c) => c[1]));
    const worldW = Math.max(2, maxX - minX);
    const worldH = Math.max(2, maxY - minY);

    const pixelScale = Math.min(3, Math.max(1.5, viewport.zoom * dpr));
    const outW = Math.min(2800, Math.max(2, Math.ceil(worldW * pixelScale)));
    const outH = Math.min(2800, Math.max(2, Math.ceil(worldH * pixelScale)));
    const outCanvas = document.createElement('canvas');
    outCanvas.width = outW;
    outCanvas.height = outH;
    const oCtx = outCanvas.getContext('2d');
    if (oCtx) {
      oCtx.save();
      oCtx.scale(outW / worldW, outH / worldH);
      oCtx.translate(sess.cx - minX, sess.cy - minY);
      oCtx.rotate(sess.rotation);
      oCtx.scale(sess.flipX ? -1 : 1, sess.flipY ? -1 : 1);
      oCtx.imageSmoothingEnabled = true;
      oCtx.imageSmoothingQuality = 'high';
      oCtx.drawImage(
        sess.sourceCanvas,
        -sess.width / 2,
        -sess.height / 2,
        sess.width,
        sess.height
      );
      oCtx.restore();
    }

    const tempKey = `mem-tr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    registerStampCanvas(tempKey, outCanvas);
    const stampId = commitLiquifyRegion(sess.cutRegion, {
      dataUrl: tempKey,
      x: minX,
      y: minY,
      width: worldW,
      height: worldH,
    });

    clearLiveCanvas();
    layerSigRef.current.delete(sess.layerId);
    cacheMetaRef.current.strokeCount = -1;
    setTimeout(() => {
      const realDataUrl = outCanvas.toDataURL('image/png');
      registerStampCanvas(realDataUrl, outCanvas);
      patchStrokeStampUrl(stampId, realDataUrl);
    }, 30);

    setTool('select');
    showToast('Applied Transform ✦');
  }, [viewport.zoom, commitLiquifyRegion, patchStrokeStampUrl, clearLiveCanvas, setTool, showToast]);

  const startTransformSession = useCallback(() => {
    const state = useCanvasStore.getState();
    const targetLayerId = state.activeLayerId || state.layers[0]?.id || 'layer-1';
    const layerObj = state.layers.find((l) => l.id === targetLayerId);
    if (layerObj?.locked) {
      showToast('Active sketch layer is locked');
      setTool('select');
      return;
    }

    const lc = layerCacheRef.current.get(targetLayerId);
    const lCtx = lc?.getContext('2d', { willReadFrequently: true });
    if (!lc || !lCtx || lc.width === 0 || lc.height === 0) {
      showToast('Nothing on active sketch layer to transform');
      setTool('select');
      return;
    }

    const { dpr, offsetX, offsetY } = canvasRectRef.current;
    let worldMinX = 0;
    let worldMinY = 0;
    let worldW = 0;
    let worldH = 0;
    let cutRegion: SelectionRegion = [];

    if (state.selectionRegion.length > 0) {
      const b = getSelectionBounds(state.selectionRegion);
      if (!b || b.width < 2 || b.height < 2) {
        showToast('Selection is too small to transform');
        setTool('select');
        return;
      }
      worldMinX = b.minX;
      worldMinY = b.minY;
      worldW = b.width;
      worldH = b.height;
      cutRegion = state.selectionRegion;
    } else {
      // Fast 2-pixel stride scan on layerCache to find tight non-transparent artwork bounds!
      const data = lCtx.getImageData(0, 0, lc.width, lc.height).data;
      let pMinX = lc.width;
      let pMinY = lc.height;
      let pMaxX = -1;
      let pMaxY = -1;
      for (let y = 0; y < lc.height; y += 2) {
        const rowOff = y * lc.width * 4;
        for (let x = 0; x < lc.width; x += 2) {
          if (data[rowOff + x * 4 + 3] > 6) {
            if (x < pMinX) pMinX = x;
            if (x > pMaxX) pMaxX = x;
            if (y < pMinY) pMinY = y;
            if (y > pMaxY) pMaxY = y;
          }
        }
      }
      if (pMaxX < pMinX || pMaxY < pMinY) {
        showToast('Active sketch layer is empty');
        setTool('select');
        return;
      }
      const pad = 4;
      pMinX = Math.max(0, pMinX - pad);
      pMinY = Math.max(0, pMinY - pad);
      pMaxX = Math.min(lc.width - 1, pMaxX + pad);
      pMaxY = Math.min(lc.height - 1, pMaxY + pad);

      worldMinX = ((pMinX / dpr) - offsetX - viewport.x) / viewport.zoom;
      worldMinY = ((pMinY / dpr) - offsetY - viewport.y) / viewport.zoom;
      worldW = ((pMaxX - pMinX + 1) / dpr) / viewport.zoom;
      worldH = ((pMaxY - pMinY + 1) / dpr) / viewport.zoom;
      cutRegion = [
        [
          [
            [worldMinX - 2, worldMinY - 2],
            [worldMinX + worldW + 2, worldMinY - 2],
            [worldMinX + worldW + 2, worldMinY + worldH + 2],
            [worldMinX - 2, worldMinY + worldH + 2],
            [worldMinX - 2, worldMinY - 2],
          ],
        ],
      ];
    }

    const sx = Math.max(0, Math.floor((worldMinX * viewport.zoom + viewport.x + offsetX) * dpr));
    const sy = Math.max(0, Math.floor((worldMinY * viewport.zoom + viewport.y + offsetY) * dpr));
    const sw = Math.max(2, Math.min(lc.width - sx, Math.ceil(worldW * viewport.zoom * dpr)));
    const sh = Math.max(2, Math.min(lc.height - sy, Math.ceil(worldH * viewport.zoom * dpr)));

    const src = document.createElement('canvas');
    src.width = sw;
    src.height = sh;
    const sCtx = src.getContext('2d');
    if (!sCtx) return;

    if (state.selectionRegion.length > 0) {
      sCtx.save();
      sCtx.scale(viewport.zoom * dpr, viewport.zoom * dpr);
      sCtx.translate(-worldMinX, -worldMinY);
      traceSelectionPath(sCtx, state.selectionRegion);
      sCtx.clip('evenodd');
      sCtx.setTransform(1, 0, 0, 1, 0, 0);
      sCtx.drawImage(lc, sx, sy, sw, sh, 0, 0, sw, sh);
      sCtx.restore();
    } else {
      sCtx.drawImage(lc, sx, sy, sw, sh, 0, 0, sw, sh);
    }

    const sess: TransformSession = {
      layerId: targetLayerId,
      sourceCanvas: src,
      cutRegion,
      origCx: worldMinX + worldW / 2,
      origCy: worldMinY + worldH / 2,
      origW: worldW,
      origH: worldH,
      cx: worldMinX + worldW / 2,
      cy: worldMinY + worldH / 2,
      width: worldW,
      height: worldH,
      rotation: 0,
      flipX: false,
      flipY: false,
    };
    transformSessionRef.current = sess;
    setTransformSession(sess);
    renderTransformLive(sess);
  }, [viewport, renderTransformLive, setTool, showToast]);

  // Auto-start / auto-apply Transform session when switching to/from 'transform' tool (CSP behavior)
  useEffect(() => {
    if (tool === 'transform') {
      if (!transformSessionRef.current) {
        startTransformSession();
      }
    } else if (transformSessionRef.current) {
      const s = transformSessionRef.current;
      const isModified =
        Math.abs(s.cx - s.origCx) > 0.5 ||
        Math.abs(s.cy - s.origCy) > 0.5 ||
        Math.abs(s.width - s.origW) > 0.5 ||
        Math.abs(s.height - s.origH) > 0.5 ||
        Math.abs(s.rotation) > 0.002 ||
        s.flipX ||
        s.flipY;
      if (isModified) {
        commitTransformSession();
      } else {
        cancelTransformSession();
      }
    }
  }, [tool, startTransformSession, commitTransformSession, cancelTransformSession]);

  const cancelCutoutDraft = useCallback(() => {
    const cur = cutoutDraftRef.current;
    if (cur?.editingBackup) {
      updateItem(cur.imageId, {
        src: cur.editingBackup.src,
        width: cur.editingBackup.width,
        height: cur.editingBackup.height,
        flippedX: cur.editingBackup.flippedX,
      });
    }
    cutoutDrawingRef.current = false;
    cutoutDraftRef.current = null;
    setCutoutDraft(null);
  }, [updateItem]);

  // Clear cutout draft whenever switching away from the Cutout tool
  useEffect(() => {
    if (tool !== 'cutout' && cutoutDraftRef.current) {
      cancelCutoutDraft();
    }
  }, [tool, cancelCutoutDraft]);

  // Re-open an existing cutout sticker's original image + boolean Lasso region on "Edit Cut"!
  useEffect(() => {
    const onEditCutout = (ev: Event) => {
      const id = (ev as CustomEvent<string>).detail;
      const img = useCanvasStore
        .getState()
        .items.find((it): it is ImageItem => it.id === id && it.type === 'image');
      if (!img?.cutoutMeta) return;
      const meta = img.cutoutMeta;
      const backup = { src: img.src, width: img.width, height: img.height, flippedX: img.flippedX };
      // Restore original full image temporarily so the user can +Add or -Subtract freely!
      updateItem(img.id, {
        src: meta.originalSrc,
        width: meta.origWidth,
        height: meta.origHeight,
        flippedX: meta.flippedX,
      });
      const worldRegion: SelectionRegion = meta.normRegion?.length
        ? meta.normRegion.map((poly) =>
            poly.map((ring) =>
              ring.map(([nx, ny]) => [img.x + nx * meta.origWidth, img.y + ny * meta.origHeight] as [number, number])
            )
          )
        : combineSelection(
            [],
            meta.normPoints.map(([nx, ny]) => [img.x + nx * meta.origWidth, img.y + ny * meta.origHeight]),
            'replace'
          );
      const draft = {
        imageId: img.id,
        region: worldRegion,
        history: [],
        points: [],
        activeOp: 'add' as LassoMode,
        closed: true,
        hoverPt: null,
        editingBackup: backup,
      };
      setCutoutOp('add');
      if (meta.smoothness !== undefined) setCutoutSmoothness(meta.smoothness);
      setTool('cutout');
      cutoutDraftRef.current = draft;
      setCutoutDraft(draft);
      showToast('Lasso Cutout Edit — draw to +Add, or switch to −Sub (hold Alt) ✦');
    };
    window.addEventListener('sparkie-edit-cutout', onEditCutout);
    return () => window.removeEventListener('sparkie-edit-cutout', onEditCutout);
  }, [updateItem, setTool, showToast]);

  const worldToImageNorm = useCallback((img: ImageItem, wx: number, wy: number): [number, number] => {
    const cx = img.x + img.width / 2;
    const cy = img.y + img.height / 2;
    let dx = wx - cx;
    let dy = wy - cy;
    if (img.rotation) {
      const rad = (-img.rotation * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const rx = dx * cos - dy * sin;
      const ry = dx * sin + dy * cos;
      dx = rx;
      dy = ry;
    }
    return [(dx + img.width / 2) / Math.max(1, img.width), (dy + img.height / 2) / Math.max(1, img.height)];
  }, []);

  const findTopImageAtWorld = useCallback(
    (wx: number, wy: number): ImageItem | null => {
      const imgs = items
        .filter((it): it is ImageItem => it.type === 'image' && it.visible !== false)
        .sort((a, b) => (b.zIndex ?? 0) - (a.zIndex ?? 0));
      for (const img of imgs) {
        const [nx, ny] = worldToImageNorm(img, wx, wy);
        if (nx >= 0 && nx <= 1 && ny >= 0 && ny <= 1) return img;
      }
      return null;
    },
    [items, worldToImageNorm]
  );

  const commitOnCanvasCutout = useCallback(
    async (replaceOriginal: boolean) => {
      const draft = cutoutDraftRef.current;
      if (!draft || (draft.region.length === 0 && draft.points.length < 3)) return;
      const targetImg = useCanvasStore
        .getState()
        .items.find((it): it is ImageItem => it.id === draft.imageId && it.type === 'image');
      if (!targetImg) return;

      const finalRegion =
        draft.region.length > 0
          ? draft.region
          : combineSelection([], draft.points, 'replace');
      if (finalRegion.length === 0) return;

      const normRegion: SelectionRegion = finalRegion.map((poly) =>
        poly.map((ring) => ring.map(([wx, wy]) => worldToImageNorm(targetImg, wx, wy)))
      );
      const normPts: [number, number][] = normRegion[0]?.[0] ?? [];

      setLoadingMessage('Extracting scrapbook sticker...');
      try {
        const result = await cutoutImageRegion(targetImg.src, normRegion, {
          flippedX: Boolean(targetImg.flippedX),
          featherPx: cutoutFeather,
          stickerBorder: false,
          smoothCurve: cutoutSmoothness > 0,
          smoothness: cutoutSmoothness,
        });
        if (!result) {
          showToast('Could not extract cutout from this image');
          return;
        }
        const scale = Math.min(1, 320 / Math.max(result.width, result.height));
        const w = Math.max(64, Math.round(result.width * scale));
        const h = Math.max(64, Math.round(result.height * scale));
        const meta = {
          originalSrc: targetImg.src,
          normPoints: normPts,
          normRegion,
          flippedX: Boolean(targetImg.flippedX),
          smoothCurve: cutoutSmoothness > 0,
          smoothness: cutoutSmoothness,
          featherPx: cutoutFeather,
          origWidth: targetImg.width,
          origHeight: targetImg.height,
        };
        if (replaceOriginal || draft.editingBackup) {
          updateItem(targetImg.id, {
            src: result.dataUrl,
            width: w,
            height: h,
            flippedX: false,
            stickerOutline: draft.editingBackup ? targetImg.stickerOutline : cutoutStickerBorder,
            cutoutMeta: meta,
          });
          showToast(draft.editingBackup ? 'Updated sticker cutout ✦' : 'Replaced image with smooth cutout ✦');
        } else {
          const cleanName = targetImg.name.replace(/\.[^.]+$/, '');
          addImage(
            result.dataUrl,
            `${cleanName} Sticker`,
            targetImg.x + targetImg.width + 24,
            targetImg.y,
            w,
            h,
            { stickerOutline: cutoutStickerBorder, cutoutMeta: meta }
          );
          showToast('Extracted smooth scrapbook sticker ✦');
        }
        cutoutDrawingRef.current = false;
        cutoutDraftRef.current = null;
        setCutoutDraft(null);
        setCutoutOp('replace');
      } catch {
        showToast('Could not export cutout');
      } finally {
        setLoadingMessage(null);
      }
    },
    [
      worldToImageNorm,
      cutoutFeather,
      cutoutSmoothness,
      cutoutStickerBorder,
      addImage,
      updateItem,
      setLoadingMessage,
      showToast,
    ]
  );

  // Keep live transform preview aligned if user pans/zooms mid-transform
  useEffect(() => {
    if (transformSessionRef.current) {
      renderTransformLive(transformSessionRef.current);
    }
  }, [viewport, renderTransformLive]);

  // Listen to quick transform buttons from ToolPropertyPanel (Flip H/V, Rotate ±90°, Apply, Cancel)
  useEffect(() => {
    const onAction = (ev: Event) => {
      const action = (ev as CustomEvent<string>).detail;
      const sess = transformSessionRef.current;
      if (!sess) return;
      if (action === 'apply') {
        commitTransformSession();
        return;
      }
      if (action === 'cancel') {
        cancelTransformSession();
        return;
      }
      let next = sess;
      if (action === 'flipX') next = { ...sess, flipX: !sess.flipX };
      else if (action === 'flipY') next = { ...sess, flipY: !sess.flipY };
      else if (action === 'rotL') next = { ...sess, rotation: sess.rotation - Math.PI / 2 };
      else if (action === 'rotR') next = { ...sess, rotation: sess.rotation + Math.PI / 2 };
      else if (action === 'reset') {
        next = {
          ...sess,
          cx: sess.origCx,
          cy: sess.origCy,
          width: sess.origW,
          height: sess.origH,
          rotation: 0,
          flipX: false,
          flipY: false,
        };
      }
      transformSessionRef.current = next;
      setTransformSession(next);
      renderTransformLive(next);
    };
    window.addEventListener('sparkie-transform', onAction);
    return () => window.removeEventListener('sparkie-transform', onAction);
  }, [commitTransformSession, cancelTransformSession, renderTransformLive]);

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
        const { dpr, offsetX, offsetY } = canvasRectRef.current;
        const layerCanvas = layerCacheRef.current.get(fl.layerId);

        if (!discardPixels) {
          const dataUrl = fl.cutCanvas.toDataURL('image/png');
          preloadStampImage(dataUrl);

          if (layerCanvas) {
            const lCtx = layerCanvas.getContext('2d');
            if (lCtx) {
              lCtx.save();
              lCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
              lCtx.translate(viewport.x + offsetX, viewport.y + offsetY);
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

  // Real-time Alpha Lock compositor: renders pre-stroke layerCache + source-atop(scratch) directly onto the layer's DOM canvas!
  const blitAlphaLockedPreview = useCallback(
    (layerId: string, scratch: HTMLCanvasElement) => {
      const domC = layerDomRefs.current.get(layerId);
      const lc = layerCacheRef.current.get(layerId);
      if (!domC || !lc) return;
      const dCtx = domC.getContext('2d');
      if (!dCtx) return;

      const row = flattenedRenderTree.find((r) => r.kind === 'layer' && r.id === layerId);
      const effOpacity = row?.effectiveOpacity ?? 1;
      const isClipped = Boolean((row?.data as { clippedToBelow?: boolean } | undefined)?.clippedToBelow);

      let baseCache: HTMLCanvasElement | null = null;
      if (isClipped) {
        for (const r of flattenedRenderTree) {
          if (r.kind !== 'layer') continue;
          if (r.id === layerId) break;
          if (!(r.data as { clippedToBelow?: boolean }).clippedToBelow && r.effectiveVisible) {
            baseCache = layerCacheRef.current.get(r.id) ?? null;
          }
        }
      }

      dCtx.save();
      dCtx.setTransform(1, 0, 0, 1, 0, 0);
      dCtx.clearRect(0, 0, domC.width, domC.height);
      // 1) Draw untouched pre-stroke layer pixels at full opacity into domC
      dCtx.drawImage(lc, 0, 0);
      // 2) Paint the live stroke STRICTLY inside existing non-transparent pixels via source-atop!
      dCtx.globalCompositeOperation = 'source-atop';
      dCtx.drawImage(scratch, 0, 0);
      // 3) Apply optional Clipping Mask to layer below
      if (baseCache) {
        dCtx.globalCompositeOperation = 'destination-in';
        dCtx.drawImage(baseCache, 0, 0);
      }
      // 4) Apply layer opacity cleanly if < 100%
      if (effOpacity < 0.995) {
        dCtx.globalCompositeOperation = 'destination-in';
        dCtx.fillStyle = `rgba(0,0,0,${effOpacity})`;
        dCtx.fillRect(0, 0, domC.width, domC.height);
      }
      dCtx.restore();
    },
    [flattenedRenderTree]
  );

  // Redraw ONLY the single active stroke on the live canvas (used for Highlighter & Dotted)
  const redrawLiveFull = useCallback(() => {
    const canvas = liveCanvasRef.current;
    const stroke = activeStrokeRef.current;
    const sized = syncCanvasSize(canvas);
    if (!canvas || !sized || !stroke) return;

    const stNow = useCanvasStore.getState();
    const layerObj = stNow.layers.find((l) => l.id === (stroke.layerId ?? activeLayerId));
    const clipFrame = layerObj?.frameId
      ? stNow.items.find((it) => it.id === layerObj.frameId && it.type === 'frame') ?? null
      : null;

    if (stroke.alphaLocked && !stroke.isEraser) {
      let scratch = liveAlphaScratchRef.current;
      if (!scratch) {
        scratch = document.createElement('canvas');
        liveAlphaScratchRef.current = scratch;
      }
      if (scratch.width !== canvas.width || scratch.height !== canvas.height) {
        scratch.width = canvas.width;
        scratch.height = canvas.height;
      }
      const sCtx = scratch.getContext('2d');
      if (!sCtx) return;
      sCtx.setTransform(sized.dpr, 0, 0, sized.dpr, 0, 0);
      sCtx.clearRect(0, 0, sized.overscanW, sized.overscanH);
      sCtx.save();
      sCtx.translate(viewport.x + sized.offsetX, viewport.y + sized.offsetY);
      sCtx.scale(viewport.zoom, viewport.zoom);
      if (clipFrame) {
        sCtx.beginPath();
        sCtx.rect(clipFrame.x, clipFrame.y, clipFrame.width, clipFrame.height);
        sCtx.clip();
      }
      renderStroke(sCtx, { ...stroke, alphaLocked: false }, false);
      sCtx.restore();
      blitAlphaLockedPreview(stroke.layerId ?? activeLayerId, scratch);
      return;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(sized.dpr, 0, 0, sized.dpr, 0, 0);
    ctx.clearRect(0, 0, sized.overscanW, sized.overscanH);

    ctx.save();
    ctx.translate(viewport.x + sized.offsetX, viewport.y + sized.offsetY);
    ctx.scale(viewport.zoom, viewport.zoom);
    if (clipFrame) {
      ctx.beginPath();
      ctx.rect(clipFrame.x, clipFrame.y, clipFrame.width, clipFrame.height);
      ctx.clip();
    }
    renderStroke(ctx, stroke, false);
    ctx.restore();
  }, [viewport, syncCanvasSize, activeLayerId, blitAlphaLockedPreview]);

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

  // Debounced thumbnail generation only when artwork/items change (not while actively panning/zooming!)
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      void (async () => {
        const thumb = await generateBoardThumbnail(
          staticCanvasRef.current,
          canvasRectRef.current,
          items,
          viewport
        );
        if (!cancelled && thumb) {
          setBoardThumbnail(thumb);
        }
      })();
    }, 4500);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [strokes.length, items.length, setBoardThumbnail]);

  // Spacebar pan + Delete selected item + Ctrl+A + Ctrl+V paste image
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const inInput =
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable ||
        (target.tagName === 'INPUT' &&
          !['range', 'checkbox', 'radio', 'color', 'button', 'submit', 'file'].includes(
            ((target as HTMLInputElement).type || 'text').toLowerCase()
          ));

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

      if (!inInput && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        toggleCanvasFlip();
        return;
      }

      if (!inInput && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'r') {
        setRPressed(true);
      }

      // Figma / Photoshop [ and ] shortcuts to reorder selected board items, folders, or sketch layers!
      if (!inInput && !e.altKey && (e.key === '[' || e.key === ']')) {
        const st = useCanvasStore.getState();
        const dir =
          e.key === ']'
            ? e.shiftKey || e.ctrlKey
              ? 'top'
              : 'up'
            : e.shiftKey || e.ctrlKey
              ? 'bottom'
              : 'down';
        if (st.selectedIds.length > 0) {
          e.preventDefault();
          for (const id of st.selectedIds) {
            st.reorderStackEntry('item', id, dir);
          }
        } else if (st.selectedLayerKeys.length > 0) {
          e.preventDefault();
          for (const k of st.selectedLayerKeys) {
            const parsed = parseNodeKey(k);
            if (parsed) st.reorderStackEntry(parsed.kind, parsed.id, dir);
          }
        } else {
          return;
        }
        showToast(
          dir === 'top'
            ? 'Brought to Front (Shift+])'
            : dir === 'up'
              ? 'Moved Forward (])'
              : dir === 'bottom'
                ? 'Sent to Back (Shift+[)'
                : 'Moved Backward ([)'
        );
        return;
      }

      if (e.key === 'Escape') {
        setQuickBrushMenu(null);
        if (cutoutDraftRef.current) {
          e.preventDefault();
          cancelCutoutDraft();
          return;
        }
        if (transformSessionRef.current) {
          e.preventDefault();
          cancelTransformSession();
          return;
        }
      }

      if (e.key === 'Enter' && !inInput && (cutoutDraftRef.current?.region.length ?? 0) > 0) {
        e.preventDefault();
        void commitOnCanvasCutout(Boolean(cutoutDraftRef.current?.editingBackup));
        return;
      }

      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !inInput) {
        const curDraft = cutoutDraftRef.current;
        if (curDraft && curDraft.history.length > 0) {
          e.preventDefault();
          const prevRegion = curDraft.history[curDraft.history.length - 1];
          const next = {
            ...curDraft,
            region: prevRegion,
            history: curDraft.history.slice(0, -1),
            points: [],
            closed: prevRegion.length > 0,
          };
          cutoutDraftRef.current = next;
          setCutoutDraft(next);
          return;
        }
      }

      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 't' && !inInput) {
        e.preventDefault();
        if (transformSessionRef.current) {
          commitTransformSession();
        } else {
          setTool('transform');
        }
        return;
      }

      if (e.key === 'Enter' && !inInput && transformSessionRef.current) {
        e.preventDefault();
        commitTransformSession();
        return;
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
        if (st.selectedIds.length > 0 || st.selectedStrokeIds.length > 0) {
          e.preventDefault();
          if (st.selectedIds.length > 0) deleteSelected();
          if (st.selectedStrokeIds.length > 0) deleteSelectedStrokes();
          return;
        }
        // CSP-style Backspace/Delete with nothing selected clears the active sketch layer (Ctrl+Z undoable!)
        e.preventDefault();
        clearActiveLayer();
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

      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'a' && !inInput) {
        e.preventDefault();
        selectAll();
      }

      // CSP / Figma Zoom Shortcuts: Ctrl + / Ctrl = (Zoom In), Ctrl - (Zoom Out), Ctrl 0 (Reset 100%)
      if (e.ctrlKey || e.metaKey) {
        if (e.key === '+' || e.key === '=' || e.code === 'NumpadAdd') {
          e.preventDefault();
          const r = canvasRectRef.current;
          applyGpuZoom(r.width / 2, r.height / 2, 1.18);
          return;
        }
        if (e.key === '-' || e.key === '_' || e.code === 'NumpadSubtract') {
          e.preventDefault();
          const r = canvasRectRef.current;
          applyGpuZoom(r.width / 2, r.height / 2, 1 / 1.18);
          return;
        }
        if (e.key === '0' || e.code === 'Numpad0') {
          e.preventDefault();
          const r = canvasRectRef.current;
          const cur = useCanvasStore.getState().viewport;
          applyGpuZoom(r.width / 2, r.height / 2, 1 / cur.zoom);
          return;
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
      if (e.key.toLowerCase() === 'r') setRPressed(false);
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

  // Silky 144fps GPU-animated Spring/Lerp Zoom (zero CPU stroke redraw during animation -> zero lag!)
  const zoomAnimRef = useRef<{
    anchorX: number;
    anchorY: number;
    targetZoom: number;
    rafId: number | null;
    lastTime: number;
  }>({
    anchorX: 0,
    anchorY: 0,
    targetZoom: 1,
    rafId: null,
    lastTime: 0,
  });

  const applyGpuZoom = useCallback(
    (anchorX: number, anchorY: number, zoomFactor: number) => {
      const store = useCanvasStore.getState();
      const cur = store.viewport;
      const anim = zoomAnimRef.current;

      const baseTarget = anim.rafId !== null ? anim.targetZoom : cur.zoom;
      anim.anchorX = anchorX;
      anim.anchorY = anchorY;
      anim.targetZoom = Math.min(4, Math.max(0.2, baseTarget * zoomFactor));

      const applyStep = (nextZoom: number) => {
        const latest = useCanvasStore.getState().viewport;
        const worldX = (anim.anchorX - latest.x) / latest.zoom;
        const worldY = (anim.anchorY - latest.y) / latest.zoom;
        const nextVp = {
          zoom: nextZoom,
          x: anim.anchorX - worldX * nextZoom,
          y: anim.anchorY - worldY * nextZoom,
        };

        isZoomingRef.current = true;
        const base = zoomBaseViewportRef.current ?? latest;
        const scale = nextVp.zoom / base.zoom;
        const tx = nextVp.x - base.x * scale;
        const ty = nextVp.y - base.y * scale;
        const gpuMatrix = `translate3d(${tx}px, ${ty}px, 0) scale(${scale})`;

        const originX = canvasRectRef.current.offsetX;
        const originY = canvasRectRef.current.offsetY;
        for (const domC of layerDomRefs.current.values()) {
          domC.style.transformOrigin = `${originX}px ${originY}px`;
          domC.style.transform = gpuMatrix;
        }

        setViewport(nextVp);
      };

      const scheduleCrispRedraw = () => {
        if (zoomDebounceRef.current) clearTimeout(zoomDebounceRef.current);
        zoomDebounceRef.current = setTimeout(() => {
          isZoomingRef.current = false;
          zoomDebounceRef.current = null;
          redrawStaticRef.current();
        }, 90);
      };

      if (!store.smoothZoom) {
        applyStep(anim.targetZoom);
        scheduleCrispRedraw();
        return;
      }

      if (anim.rafId !== null) return;
      anim.lastTime = performance.now();

      const tick = (now: number) => {
        const dt = Math.min(0.05, Math.max(0.004, (now - anim.lastTime) / 1000));
        anim.lastTime = now;

        const latestZoom = useCanvasStore.getState().viewport.zoom;
        const diffRatio = Math.abs(anim.targetZoom - latestZoom) / Math.max(0.001, anim.targetZoom);

        if (diffRatio < 0.0025) {
          applyStep(anim.targetZoom);
          anim.rafId = null;
          scheduleCrispRedraw();
          return;
        }

        // Frame-rate independent smooth exponential interpolation (butter smooth at 60/120/144Hz!)
        const alpha = 1 - Math.exp(-dt * 20);
        const nextZoom = latestZoom + (anim.targetZoom - latestZoom) * alpha;
        applyStep(nextZoom);
        anim.rafId = requestAnimationFrame(tick);
      };

      anim.rafId = requestAnimationFrame(tick);
    },
    [setViewport]
  );

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    if (e.ctrlKey && e.altKey) {
      const step = brushSize >= 60 ? 10 : brushSize >= 20 ? 4 : 2;
      const delta = e.deltaY < 0 ? step : -step;
      setBrushSize(Math.min(300, Math.max(1, brushSize + delta)));
      return;
    }
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;

    const mouseX = canvasFlippedX ? rect.width - (e.clientX - rect.left) : e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    // Normalize wheel/trackpad delta for silky continuous exponential zoom
    const clampedDelta = Math.max(-140, Math.min(140, e.deltaY));
    const zoomFactor = Math.exp(-clampedDelta * 0.00145);
    applyGpuZoom(mouseX, mouseY, zoomFactor);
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

    // CSP-style Transform: clicking outside the transform bounding box prompts to Apply / Discard!
    if (transformSessionRef.current && e.button === 0 && !spacePressed) {
      e.preventDefault();
      e.stopPropagation();
      const s = transformSessionRef.current;
      const isModified =
        Math.abs(s.cx - s.origCx) > 0.5 ||
        Math.abs(s.cy - s.origCy) > 0.5 ||
        Math.abs(s.width - s.origW) > 0.5 ||
        Math.abs(s.height - s.origH) > 0.5 ||
        Math.abs(s.rotation) > 0.002 ||
        s.flipX ||
        s.flipY;
      if (isModified) {
        setTransformPromptOpen(true);
      } else {
        cancelTransformSession();
      }
      return;
    }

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
        const { offsetX, offsetY } = canvasRectRef.current;
        cutCtx.save();
        cutCtx.scale(viewport.zoom * dpr, viewport.zoom * dpr);
        cutCtx.translate(-bounds.minX, -bounds.minY);
        traceSelectionPath(cutCtx, selectionRegion);
        cutCtx.clip('evenodd');
        cutCtx.setTransform(1, 0, 0, 1, 0, 0);
        const sx = (bounds.minX * viewport.zoom + viewport.x + offsetX) * dpr;
        const sy = (bounds.minY * viewport.zoom + viewport.y + offsetY) * dpr;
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
            lCtx.translate(viewport.x + offsetX, viewport.y + offsetY);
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
        startY: e.clientY,
        origSize: brushSize,
        anchorX: ax,
        anchorY: ay,
      };
      setResizingBrush({ x: ax, y: ay, size: brushSize });
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }

    // CSP Hold-Alt Eyedropper (Alt without Ctrl): disabled during Cutout so Alt = Subtract!
    if ((altPressed || e.altKey) && !e.ctrlKey && tool !== 'cutout') {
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
      const st = useCanvasStore.getState();
      activeStrokeRef.current = {
        id: `er-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        layerId: activeLayerId,
        brush: 'soft',
        color: '#000000',
        size: brushSize,
        opacity: brushOpacity,
        density: brushDensity,
        hardness: brushHardness,
        dynamicsSnapshot: {
          curve: [...st.pressureCurve] as [number, number, number, number],
          sizePressure: st.sizeDynamics.penPressure,
          sizeVelocity: st.sizeDynamics.velocity,
          sizeMin: st.sizeDynamics.minValue,
          sizeCurve: st.sizeDynamics.curve ? ([...st.sizeDynamics.curve] as [number, number, number, number]) : undefined,
          opacityPressure: st.opacityDynamics.penPressure,
          opacityVelocity: st.opacityDynamics.velocity,
          opacityMin: st.opacityDynamics.minValue,
          opacityCurve: st.opacityDynamics.curve ? ([...st.opacityDynamics.curve] as [number, number, number, number]) : undefined,
          densityPressure: st.densityDynamics.penPressure,
          densityVelocity: st.densityDynamics.velocity,
          densityMin: st.densityDynamics.minValue,
          densityCurve: st.densityDynamics.curve ? ([...st.densityDynamics.curve] as [number, number, number, number]) : undefined,
        },
        points: [[world.x, world.y, initialPressure]],
        isPen,
        isEraser: true,
      };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }

    // CSP Canvas Rotation: Hold R + Drag anywhere on canvas to rotate viewport smoothly!
    if (rPressed && e.button === 0) {
      e.preventDefault();
      e.stopPropagation();
      const rect = canvasRectRef.current;
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      rotateCanvasRef.current = {
        startAngle: Math.atan2(e.clientY - cy, e.clientX - cx),
        origRot: canvasRotation,
      };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }

    if (tool === 'cutout') {
      e.preventDefault();
      e.stopPropagation();
      const existing = cutoutDraftRef.current;
      const hitImg = findTopImageAtWorld(world.x, world.y);

      if (cutoutMode === 'magicBg') {
        if (!hitImg) {
          showToast('Click directly on the background of an image to remove it');
          return;
        }
        const [nx, ny] = worldToImageNorm(hitImg, world.x, world.y);
        setLoadingMessage('Removing background...');
        void (async () => {
          try {
            const res = await magicRemoveBgFromImage(hitImg.src, nx, ny, {
              flippedX: Boolean(hitImg.flippedX),
              tolerance: cutoutTolerance,
              featherPx: cutoutFeather,
              stickerBorder: false,
            });
            if (!res) {
              showToast('Could not remove background from that spot');
              return;
            }
            const scale = Math.min(1, 320 / Math.max(res.width, res.height));
            const w = Math.max(64, Math.round(res.width * scale));
            const h = Math.max(64, Math.round(res.height * scale));
            const cleanName = hitImg.name.replace(/\.[^.]+$/, '');
            addImage(
              res.dataUrl,
              `${cleanName} Cutout`,
              hitImg.x + hitImg.width + 24,
              hitImg.y,
              w,
              h,
              { stickerOutline: cutoutStickerBorder }
            );
            showToast('Removed background & extracted sticker ✦');
          } catch {
            showToast('Could not process background removal');
          } finally {
            setLoadingMessage(null);
          }
        })();
        return;
      }

      const effectiveOp: LassoMode =
        !existing || existing.region.length === 0
          ? 'replace'
          : e.altKey
            ? 'subtract'
            : e.shiftKey
              ? 'add'
              : cutoutOp;

      if (cutoutMode === 'freehand') {
        // Allow starting anywhere (even just outside an image!) and auto-lock onto the first image touched!
        cutoutDrawingRef.current = true;
        const keepExisting = existing && existing.region.length > 0 && effectiveOp !== 'replace';
        const next = {
          imageId: keepExisting ? existing.imageId : hitImg?.id ?? '',
          region: keepExisting ? existing.region : [],
          history: keepExisting ? existing.history : [],
          points: [[world.x, world.y] as [number, number]],
          activeOp: effectiveOp,
          closed: false,
          hoverPt: null,
          editingBackup: existing?.editingBackup,
        };
        cutoutDraftRef.current = next;
        setCutoutDraft(next);
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        return;
      }

      // Polygon click-to-click mode with New / + Add / - Subtract support!
      if (!existing || existing.closed || existing.points.length === 0) {
        const keepExisting = existing && existing.region.length > 0 && effectiveOp !== 'replace';
        const next = {
          imageId: keepExisting ? existing.imageId : hitImg?.id ?? '',
          region: keepExisting ? existing.region : [],
          history: keepExisting ? existing.history : [],
          points: [[world.x, world.y] as [number, number]],
          activeOp: effectiveOp,
          closed: false,
          hoverPt: null,
          editingBackup: existing?.editingBackup,
        };
        cutoutDraftRef.current = next;
        setCutoutDraft(next);
        return;
      }
      if (existing.points.length >= 3) {
        const [sx, sy] = existing.points[0];
        if (Math.hypot(world.x - sx, world.y - sy) < 16 / viewport.zoom) {
          const resolvedId = existing.imageId || hitImg?.id || '';
          if (!resolvedId) {
            showToast('Your cutout path did not touch any image');
            cutoutDraftRef.current = null;
            setCutoutDraft(null);
            return;
          }
          const combined = combineSelection(existing.region, existing.points, existing.activeOp);
          const closedDraft = {
            ...existing,
            imageId: resolvedId,
            region: combined,
            history: [...existing.history.slice(-19), existing.region],
            points: [],
            closed: combined.length > 0,
            hoverPt: null,
          };
          cutoutDraftRef.current = closedDraft;
          setCutoutDraft(closedDraft);
          if (combined.length > 0 && cutoutOp === 'replace') setCutoutOp('add');
          return;
        }
      }
      const next = {
        ...existing,
        imageId: existing.imageId || hitImg?.id || '',
        points: [...existing.points, [world.x, world.y] as [number, number]],
      };
      cutoutDraftRef.current = next;
      setCutoutDraft(next);
      return;
    }

    if (tool === 'bucket') {
      if (activeLayerRow?.effectiveLocked) {
        showToast('Active sketch layer is locked');
        return;
      }
      if (activeLayerRow && !activeLayerRow.effectiveVisible) {
        showToast('Active sketch layer is hidden');
        return;
      }
      e.preventDefault();
      selectItem(null);
      const stBucket = useCanvasStore.getState();
      const bLayer = stBucket.layers.find((l) => l.id === activeLayerId);
      const bFrame = bLayer?.frameId
        ? stBucket.items.find((it) => it.id === bLayer.frameId && it.type === 'frame') ?? null
        : null;
      if (bFrame) {
        if (
          world.x < bFrame.x ||
          world.x > bFrame.x + bFrame.width ||
          world.y < bFrame.y ||
          world.y > bFrame.y + bFrame.height
        ) {
          showToast('Fill only works inside the active Frame');
          return;
        }
      } else if (!stBucket.items.some((it) => it.type === 'frame')) {
        showToast('Tip: Create a Frame for crisp bounded Paint Bucket fills');
      }
      const { dpr, offsetX, offsetY } = canvasRectRef.current;
      const refCanvas = bucketReferOtherLayers
        ? staticCanvasRef.current
        : layerCacheRef.current.get(activeLayerId);
      const refCtx = refCanvas?.getContext('2d', { willReadFrequently: true });
      if (!refCanvas || !refCtx || refCanvas.width === 0 || refCanvas.height === 0) {
        showToast('Nothing to fill yet');
        return;
      }
      const px = (world.x * viewport.zoom + viewport.x + offsetX) * dpr;
      const py = (world.y * viewport.zoom + viewport.y + offsetY) * dpr;
      const imgData = refCtx.getImageData(0, 0, refCanvas.width, refCanvas.height);
      const filled = runFloodFill(
        imgData,
        px,
        py,
        brushColor,
        bucketTolerance,
        brushOpacity,
        bucketExpand
      );
      if (!filled) return;

      const wx = (filled.minX / dpr - offsetX - viewport.x) / viewport.zoom;
      const wy = (filled.minY / dpr - offsetY - viewport.y) / viewport.zoom;
      const ww = filled.width / dpr / viewport.zoom;
      const wh = filled.height / dpr / viewport.zoom;

      const tempKey = `mem-fill-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      registerStampCanvas(tempKey, filled.canvas);
      const fillId = `fill-bkt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      addStroke({
        id: fillId,
        layerId: activeLayerId,
        brush: 'pixelStamp',
        color: brushColor,
        size: 1,
        opacity: 1,
        points: [],
        stamp: {
          dataUrl: tempKey,
          x: wx,
          y: wy,
          width: ww,
          height: wh,
        },
      });
      setTimeout(() => {
        const realDataUrl = filled.canvas.toDataURL('image/png');
        registerStampCanvas(realDataUrl, filled.canvas);
        patchStrokeStampUrl(fillId, realDataUrl);
      }, 30);
      return;
    }

    if (tool === 'liquify') {
      if (activeLayerRow?.effectiveLocked) {
        showToast('Active sketch layer is locked');
        return;
      }
      if (activeLayerRow && !activeLayerRow.effectiveVisible) {
        showToast('Active sketch layer is hidden');
        return;
      }
      // Ensure layer cache is 100% synced to the current zoomed/panned viewport before Liquify reads pixels!
      const curVpKey = `${viewport.x.toFixed(2)},${viewport.y.toFixed(2)},${viewport.zoom.toFixed(4)}`;
      if (isZoomingRef.current || cacheMetaRef.current.vpKey !== curVpKey) {
        if (zoomAnimRef.current.rafId !== null) {
          cancelAnimationFrame(zoomAnimRef.current.rafId);
          zoomAnimRef.current.rafId = null;
        }
        if (zoomDebounceRef.current) {
          clearTimeout(zoomDebounceRef.current);
          zoomDebounceRef.current = null;
        }
        isZoomingRef.current = false;
        zoomBaseViewportRef.current = null;
        for (const domC of layerDomRefs.current.values()) {
          domC.style.transform = '';
        }
        redrawStatic();
      }
      const lc = layerCacheRef.current.get(activeLayerId);
      const lCtx = lc?.getContext('2d', { willReadFrequently: true });
      if (!lc || !lCtx || lc.width === 0 || lc.height === 0) return;
      e.preventDefault();
      selectItem(null);

      const { dpr, offsetX, offsetY } = canvasRectRef.current;
      const px = (world.x * viewport.zoom + viewport.x + offsetX) * dpr;
      const py = (world.y * viewport.zoom + viewport.y + offsetY) * dpr;
      const imgData = lCtx.getImageData(0, 0, lc.width, lc.height);
      const session = createLiquifySession(imgData);

      const initialLiqPressure = e.pointerType === 'pen' ? Math.max(0.05, e.pressure) : 1;
      liquifyRef.current = {
        layerId: activeLayerId,
        session,
        lastPx: px,
        lastPy: py,
        pendingPx: px,
        pendingPy: py,
        pendingPressure: initialLiqPressure,
        rafId: null,
        dirtyMinX: lc.width,
        dirtyMinY: lc.height,
        dirtyMaxX: 0,
        dirtyMaxY: 0,
        moved: false,
      };

      // For Expand / Pinch, apply an immediate initial gentle pulse on click
      if (liquifyMode !== 'push') {
        const radiusPx = (liquifySize * viewport.zoom * dpr) / 2;
        const box = stepLiquifySession(
          session,
          px,
          py,
          0,
          0,
          radiusPx,
          liquifyStrength,
          liquifyMode,
          liquifyOpacity
        );
        if (box) {
          liquifyRef.current.dirtyMinX = box.minX;
          liquifyRef.current.dirtyMinY = box.minY;
          liquifyRef.current.dirtyMaxX = box.maxX;
          liquifyRef.current.dirtyMaxY = box.maxY;
          liquifyRef.current.moved = true;
          const domC = layerDomRefs.current.get(activeLayerId);
          domC
            ?.getContext('2d')
            ?.putImageData(
              session.outImgData,
              0,
              0,
              box.minX,
              box.minY,
              box.maxX - box.minX + 1,
              box.maxY - box.minY + 1
            );
        }
      }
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
      // Check if clicking directly on a visible, unlocked sketch stroke!
      const visibleUnlockedLayerIds = new Set(
        flattenedRenderTree
          .filter((r) => r.kind === 'layer' && r.effectiveVisible && !r.effectiveLocked)
          .map((r) => r.id)
      );
      const fallbackId = layers[0]?.id ?? 'layer-1';
      let hitStroke: StrokeItem | null = null;
      for (let i = strokes.length - 1; i >= 0; i--) {
        const st = strokes[i];
        if (!visibleUnlockedLayerIds.has(st.layerId ?? fallbackId)) continue;
        if (st.isEraser || st.brush === 'lassoFill') continue;
        if (hitTestStroke(st, world.x, world.y, 12 / viewport.zoom)) {
          hitStroke = st;
          break;
        }
      }
      if (hitStroke) {
        (document.activeElement as HTMLElement | null)?.blur?.();
        if (!e.shiftKey) selectItem(null);
        const cur = useCanvasStore.getState().selectedStrokeIds;
        if (e.shiftKey) {
          setSelectedStrokeIds(
            cur.includes(hitStroke.id) ? cur.filter((id) => id !== hitStroke!.id) : [...cur, hitStroke.id]
          );
        } else {
          setSelectedStrokeIds([hitStroke.id]);
        }
        return;
      }

      if (!e.shiftKey) {
        selectItem(null);
        setSelectedStrokeIds([]);
      }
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

    if (tool === 'frame') {
      e.preventDefault();
      const box = { startX: world.x, startY: world.y, currX: world.x, currY: world.y };
      frameDrawRef.current = box;
      setFrameDraw(box);
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }

    if (isBrushTool(tool)) {
      // If the user clicked a Frame and starts drawing, auto-select its top sketch layer (or create one!)
      const storeNow = useCanvasStore.getState();
      let strokeLayerId = activeLayerId;
      if (storeNow.selectedIds.length === 1) {
        const selItem = storeNow.items.find((it) => it.id === storeNow.selectedIds[0]);
        if (selItem && selItem.type === 'frame') {
          const ensured = storeNow.ensureFrameSketchLayer(selItem.id);
          if (ensured) strokeLayerId = ensured;
        }
      }

      if (strokeLayerId === activeLayerId && activeLayerRow?.effectiveLocked) {
        showToast('Active sketch layer is locked');
        return;
      }
      if (strokeLayerId === activeLayerId && activeLayerRow && !activeLayerRow.effectiveVisible) {
        showToast('Active sketch layer is hidden');
        return;
      }

      // Prompt user gently if they try to draw outside a Frame while a Frame's sketch layer is active
      const activeStrokeLayer = useCanvasStore.getState().layers.find((l) => l.id === strokeLayerId);
      const activeClipFrame = activeStrokeLayer?.frameId
        ? useCanvasStore
            .getState()
            .items.find((it) => it.id === activeStrokeLayer.frameId && it.type === 'frame') ?? null
        : null;
      if (activeClipFrame && activeClipFrame.type === 'frame') {
        const cx = activeClipFrame.x + activeClipFrame.width / 2;
        const cy = activeClipFrame.y + activeClipFrame.height / 2;
        let dx = world.x - cx;
        let dy = world.y - cy;
        if (activeClipFrame.rotation) {
          const rad = (-activeClipFrame.rotation * Math.PI) / 180;
          const cos = Math.cos(rad);
          const sin = Math.sin(rad);
          const rx = dx * cos - dy * sin;
          const ry = dx * sin + dy * cos;
          dx = rx;
          dy = ry;
        }
        const outside =
          Math.abs(dx) > activeClipFrame.width / 2 || Math.abs(dy) > activeClipFrame.height / 2;
        if (outside) {
          showToast(`Selected on "${activeClipFrame.title}" — draw inside the frame or pick a free sketch layer`);
        }
      }

      e.preventDefault();
      selectItem(null);
      clearLiveCanvas();
      const isPen = e.pointerType === 'pen';
      const initialPressure = isPen ? Math.max(0.05, e.pressure) : 0.5;
      lastPressureRef.current = initialPressure;

      const point: StrokePoint = [world.x, world.y, initialPressure];
      const usesWetMix = !isTransparentColor && (tool === 'oil' || tool === 'denseSketch');
      let initialOilColors: string[] | undefined;

      // CSP Wet Color Mixing (Impasto Oil & Dense Sketch):
      // snapshot the active layer's pixels ONCE into RAM for zero-lag wet-color mixing!
      if (usesWetMix) {
        const lc = layerCacheRef.current.get(strokeLayerId);
        const lCtx = lc?.getContext('2d', { willReadFrequently: true });
        if (lc && lCtx && lc.width > 0 && lc.height > 0) {
          const imgData = lCtx.getImageData(0, 0, lc.width, lc.height);
          const { dpr, offsetX, offsetY } = canvasRectRef.current;
          const sx = Math.round((world.x * viewport.zoom + viewport.x + offsetX) * dpr);
          const sy = Math.round((world.y * viewport.zoom + viewport.y + offsetY) * dpr);
          let under: [number, number, number, number] | null = null;
          if (sx >= 0 && sx < lc.width && sy >= 0 && sy < lc.height) {
            const idx = (sy * lc.width + sx) * 4;
            under = [
              imgData.data[idx],
              imgData.data[idx + 1],
              imgData.data[idx + 2],
              imgData.data[idx + 3],
            ];
          }
          const mixed = mixOilPaintColor(
            brushColor,
            null,
            under,
            oilPaintAmount,
            oilColorStretch,
            initialPressure,
            secondaryColor,
            subColorMix
          );
          oilMixRef.current = {
            pixels: imgData.data,
            width: lc.width,
            height: lc.height,
            carry: mixed.nextCarry,
          };
          initialOilColors = [mixed.hex ?? brushColor];
        } else {
          oilMixRef.current = null;
          initialOilColors = [brushColor];
        }
      } else {
        oilMixRef.current = null;
      }

      const stSnap = useCanvasStore.getState();
      const targetLayerMeta = useCanvasStore
        .getState()
        .layers.find((l) => l.id === strokeLayerId);
      activeStrokeRef.current = {
        id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        layerId: strokeLayerId,
        alphaLocked: Boolean(targetLayerMeta?.alphaLock),
        brush: tool,
        color: brushColor,
        size: brushSize,
        opacity: brushOpacity,
        density: brushDensity,
        hardness: tool === 'soft' || tool === 'denseSketch' ? brushHardness : undefined,
        textureGrain: tool === 'oil' || tool === 'denseSketch' ? brushTexture : undefined,
        paintAmount: usesWetMix ? oilPaintAmount : undefined,
        colorStretch: usesWetMix ? oilColorStretch : undefined,
        subColorMix: usesWetMix ? subColorMix : undefined,
        thickness: stSnap.brushThickness,
        angle: stSnap.brushAngle,
        followDirection: stSnap.brushFollowDirection,
        spacing: tool === 'dotted' ? stSnap.dottedSpacing : stSnap.brushSpacing,
        dottedShape: tool === 'dotted' ? stSnap.dottedShape : undefined,
        dottedLength: tool === 'dotted' ? stSnap.dottedLength : undefined,
        dottedScatter: tool === 'dotted' ? stSnap.dottedScatter : undefined,
        dottedSizeJitter: tool === 'dotted' ? stSnap.dottedSizeJitter : undefined,
        dottedOpacityJitter: tool === 'dotted' ? stSnap.dottedOpacityJitter : undefined,
        startTaper: stSnap.startTaper,
        endTaper: stSnap.endTaper,
        dynamicsSnapshot: {
          curve: [...stSnap.pressureCurve] as [number, number, number, number],
          sizePressure: stSnap.sizeDynamics.penPressure,
          sizeVelocity: stSnap.sizeDynamics.velocity,
          sizeMin: stSnap.sizeDynamics.minValue,
          sizeCurve: stSnap.sizeDynamics.curve ? ([...stSnap.sizeDynamics.curve] as [number, number, number, number]) : undefined,
          opacityPressure: stSnap.opacityDynamics.penPressure,
          opacityVelocity: stSnap.opacityDynamics.velocity,
          opacityMin: stSnap.opacityDynamics.minValue,
          opacityCurve: stSnap.opacityDynamics.curve ? ([...stSnap.opacityDynamics.curve] as [number, number, number, number]) : undefined,
          densityPressure: stSnap.densityDynamics.penPressure,
          densityVelocity: stSnap.densityDynamics.velocity,
          densityMin: stSnap.densityDynamics.minValue,
          densityCurve: stSnap.densityDynamics.curve ? ([...stSnap.densityDynamics.curve] as [number, number, number, number]) : undefined,
        },
        oilColors: initialOilColors,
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

    if (rotateCanvasRef.current) {
      e.preventDefault();
      e.stopPropagation();
      const rect = canvasRectRef.current;
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const ang = Math.atan2(e.clientY - cy, e.clientX - cx);
      let nextRot =
        rotateCanvasRef.current.origRot +
        (((ang - rotateCanvasRef.current.startAngle) * 180) / Math.PI) *
          (canvasFlippedX ? -1 : 1);
      if (e.shiftKey) {
        nextRot = Math.round(nextRot / 15) * 15;
      }
      setCanvasRotation(nextRot);
      return;
    }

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
      // Support BOTH X (left/right) and Y (up/down) drag for natural brush resizing up to 300px
      const dx = e.clientX - brushResizeRef.current.startX;
      const dy = brushResizeRef.current.startY - e.clientY;
      const delta = dx + dy;
      const speed = brushResizeRef.current.origSize >= 60 ? 1.2 : 0.45;
      const nextSize = Math.min(300, Math.max(1, Math.round(brushResizeRef.current.origSize + delta * speed)));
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
      // Invert horizontal pan delta when the canvas is mirrored (F) so grabbing follows your hand 1:1!
      const dx = (canvasFlippedX ? -1 : 1) * (e.clientX - panRef.current.startX);
      const dy = e.clientY - panRef.current.startY;
      panOffsetRef.current = { dx, dy };
      // Shift all layer canvases on the GPU with zero CPU redraw during pan!
      if (staticCanvasRef.current) {
        staticCanvasRef.current.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
      }
      if (backStaticCanvasRef.current) {
        backStaticCanvasRef.current.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
      }
      for (const domC of layerDomRefs.current.values()) {
        domC.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
      }
      setViewport({
        ...viewport,
        x: panRef.current.origX + dx,
        y: panRef.current.origY + dy,
      });
      return;
    }

    if (liquifyRef.current) {
      e.stopPropagation();
      const liq = liquifyRef.current;
      const world = screenToWorld(e.clientX, e.clientY);
      const { dpr, offsetX, offsetY } = canvasRectRef.current;
      liq.pendingPx = (world.x * viewport.zoom + viewport.x + offsetX) * dpr;
      liq.pendingPy = (world.y * viewport.zoom + viewport.y + offsetY) * dpr;
      // Evaluate stylus pressure through the user's Liquify Pressure Curve!
      const stLiq = useCanvasStore.getState();
      let liqPressure = 1;
      if (stLiq.liquifyUsePressure && e.pointerType === 'pen') {
        const rawP = Math.max(0.05, Math.min(1, e.pressure));
        const [, y1, , y2] = stLiq.liquifyPressureCurve;
        const u = 1 - rawP;
        // Smooth cubic Bezier curve evaluation on [0, y1, y2, 1]
        liqPressure = Math.max(0.08, Math.min(1, 3 * u * u * rawP * y1 + 3 * u * rawP * rawP * y2 + rawP * rawP * rawP));
      }
      (liq as any).pendingPressure = liqPressure;

      // Batch Liquify warps strictly to 1 per animation frame (eliminates 240Hz XP-Pen event backlog!)
      if (liq.rafId === null) {
        liq.rafId = requestAnimationFrame(() => {
          liq.rafId = null;
          if (!liquifyRef.current) return;
          const totalDx = liq.pendingPx - liq.lastPx;
          const totalDy = liq.pendingPy - liq.lastPy;
          const dist = Math.hypot(totalDx, totalDy);
          if (dist < 1.5 && liquifyMode === 'push') return;

          const radiusPx = (liquifySize * viewport.zoom * dpr) / 2;
          // CSP-style dense sub-stepping so fast strokes warp continuously like wet clay
          const stepSize = Math.max(2, radiusPx * 0.2);
          const steps = Math.max(1, Math.min(12, Math.ceil(dist / stepSize)));
          const stepDx = totalDx / steps;
          const stepDy = totalDy / steps;

          let bMinX = liq.session.width;
          let bMinY = liq.session.height;
          let bMaxX = 0;
          let bMaxY = 0;

          for (let s = 1; s <= steps; s++) {
            const cx = liq.lastPx + stepDx * s;
            const cy = liq.lastPy + stepDy * s;
            const effectiveStrength = liquifyStrength * (0.2 + ((liq as any).pendingPressure ?? 1) * 0.8);
            const box = stepLiquifySession(
              liq.session,
              cx,
              cy,
              stepDx,
              stepDy,
              radiusPx,
              effectiveStrength,
              liquifyMode,
              liquifyOpacity
            );
            if (box) {
              bMinX = Math.min(bMinX, box.minX);
              bMinY = Math.min(bMinY, box.minY);
              bMaxX = Math.max(bMaxX, box.maxX);
              bMaxY = Math.max(bMaxY, box.maxY);
              liq.dirtyMinX = Math.min(liq.dirtyMinX, box.minX);
              liq.dirtyMinY = Math.min(liq.dirtyMinY, box.minY);
              liq.dirtyMaxX = Math.max(liq.dirtyMaxX, box.maxX);
              liq.dirtyMaxY = Math.max(liq.dirtyMaxY, box.maxY);
              liq.moved = true;
            }
          }

          liq.lastPx = liq.pendingPx;
          liq.lastPy = liq.pendingPy;

          if (bMaxX >= bMinX && bMaxY >= bMinY) {
            const domC = layerDomRefs.current.get(liq.layerId);
            domC
              ?.getContext('2d')
              ?.putImageData(
                liq.session.outImgData,
                0,
                0,
                bMinX,
                bMinY,
                bMaxX - bMinX + 1,
                bMaxY - bMinY + 1
              );
          }
        });
      }
      return;
    }

    if (tool === 'cutout' && cutoutDraftRef.current) {
      const world = screenToWorld(e.clientX, e.clientY);
      const cur = cutoutDraftRef.current;
      if (cutoutMode === 'freehand' && cutoutDrawingRef.current) {
        const last = cur.points[cur.points.length - 1];
        // Live Cutout Stabilizer (silky smooth pull eliminates hand jitter!)
        const smoothAlpha = cutoutStabilization > 0 ? 1 - (cutoutStabilization / 100) * 0.86 : 1;
        const sx = last ? last[0] + (world.x - last[0]) * smoothAlpha : world.x;
        const sy = last ? last[1] + (world.y - last[1]) * smoothAlpha : world.y;
        if (!last || Math.hypot(sx - last[0], sy - last[1]) >= 2.5 / viewport.zoom) {
          const touchedId = cur.imageId || findTopImageAtWorld(sx, sy)?.id || '';
          const next = {
            ...cur,
            imageId: touchedId,
            points: [...cur.points, [sx, sy] as [number, number]],
          };
          cutoutDraftRef.current = next;
          setCutoutDraft(next);
        }
        return;
      }
      if (cutoutMode === 'polygon' && !cur.closed) {
        const next = { ...cur, hoverPt: [world.x, world.y] as [number, number] };
        cutoutDraftRef.current = next;
        setCutoutDraft(next);
        return;
      }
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

    if (frameDrawRef.current) {
      const world = screenToWorld(e.clientX, e.clientY);
      const fd = frameDrawRef.current;
      let currX = world.x;
      let currY = world.y;
      if (e.shiftKey) {
        const dx = currX - fd.startX;
        const dy = currY - fd.startY;
        const side = Math.max(Math.abs(dx), Math.abs(dy));
        currX = fd.startX + (dx >= 0 ? side : -side);
        currY = fd.startY + (dy >= 0 ? side : -side);
      }
      const nextBox = { ...fd, currX, currY };
      frameDrawRef.current = nextBox;
      setFrameDraw(nextBox);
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

      const visibleUnlockedLayerIds = new Set(
        flattenedRenderTree
          .filter((r) => r.kind === 'layer' && r.effectiveVisible && !r.effectiveLocked)
          .map((r) => r.id)
      );
      const fallbackId = layers[0]?.id ?? 'layer-1';
      const strokeHits = strokes
        .filter((st) => {
          if (!visibleUnlockedLayerIds.has(st.layerId ?? fallbackId)) return false;
          if (st.isEraser || st.brush === 'lassoFill') return false;
          if (st.stamp) {
            return (
              st.stamp.x < maxX &&
              st.stamp.x + st.stamp.width > minX &&
              st.stamp.y < maxY &&
              st.stamp.y + st.stamp.height > minY
            );
          }
          return st.points.some(([px, py]) => px >= minX && px <= maxX && py >= minY && py <= maxY);
        })
        .map((st) => st.id);

      (document.activeElement as HTMLElement | null)?.blur?.();
      setSelectedIds(hits);
      setSelectedStrokeIds(strokeHits);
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
      // Shift Straight Line mode: hold Shift while drawing to pull a crisp straight line from start to cursor!
      if (e.shiftKey && !stroke.isEraser && pts.length >= 1) {
        const rawEnd = screenToWorld(e.clientX, e.clientY);
        const p0 = pts[0];
        const endP = stroke.isPen ? Math.max(0.15, e.pressure || lastPressureRef.current) : 0.5;
        const dist = Math.hypot(rawEnd.x - p0[0], rawEnd.y - p0[1]);
        const steps = Math.max(2, Math.min(200, Math.ceil(dist / Math.max(2, stroke.size * 0.25))));
        const linePts: StrokePoint[] = [];
        for (let k = 0; k <= steps; k++) {
          const t = k / steps;
          linePts.push([
            p0[0] + (rawEnd.x - p0[0]) * t,
            p0[1] + (rawEnd.y - p0[1]) * t,
            p0[2] + (endP - p0[2]) * t,
          ]);
        }
        stroke.points = linePts;
        if (stroke.oilColors && stroke.oilColors.length > 0) {
          const baseHex = stroke.oilColors[0] ?? stroke.color;
          stroke.oilColors = linePts.map(() => baseHex);
        }
        redrawLiveFull();
        return;
      }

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

        // Live CSP Wet-Color Mixing from RAM pixel snapshot (zero GPU stall!)
        if (
          (stroke.brush === 'oil' || stroke.brush === 'denseSketch') &&
          !stroke.isEraser &&
          stroke.oilColors
        ) {
          const om = oilMixRef.current;
          let under: [number, number, number, number] | null = null;
          if (om) {
            const { dpr, offsetX, offsetY } = canvasRectRef.current;
            const sx = Math.round((wx * viewport.zoom + viewport.x + offsetX) * dpr);
            const sy = Math.round((wy * viewport.zoom + viewport.y + offsetY) * dpr);
            if (sx >= 0 && sx < om.width && sy >= 0 && sy < om.height) {
              const idx = (sy * om.width + sx) * 4;
              under = [om.pixels[idx], om.pixels[idx + 1], om.pixels[idx + 2], om.pixels[idx + 3]];
            }
            const mixed = mixOilPaintColor(
              stroke.color,
              om.carry,
              under,
              stroke.paintAmount ?? 0.8,
              stroke.colorStretch ?? 0.2,
              pressure,
              secondaryColor,
              stroke.subColorMix ?? 0
            );
            om.carry = mixed.nextCarry;
            stroke.oilColors.push(
              mixed.hex ?? stroke.oilColors[stroke.oilColors.length - 1] ?? stroke.color
            );
          } else {
            stroke.oilColors.push(stroke.color);
          }
        }
      }

      if (pts.length === startIndex) return;

      // Precise Eraser / CSP 'C' Transparent Color:
      if (stroke.isEraser) {
        const canvas = layerDomRefs.current.get(activeLayerId) ?? staticCanvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (ctx) {
          const { dpr, offsetX, offsetY } = canvasRectRef.current;
          ctx.save();
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.translate(viewport.x + offsetX, viewport.y + offsetY);
          ctx.scale(viewport.zoom, viewport.zoom);
          if (stroke.clipRegion && stroke.clipRegion.length > 0) {
            traceSelectionPath(ctx, stroke.clipRegion);
            ctx.clip('evenodd');
          }
          ctx.globalCompositeOperation = 'destination-out';
          const op = stroke.opacity ?? 1;
          const den = stroke.density ?? 1;
          const hard = stroke.hardness ?? 0.4;

          for (let i = Math.max(1, startIndex); i < pts.length; i++) {
            if (stroke.brush === 'pencil') {
              drawPencilSegment(ctx, '#000000', stroke.size, op, stroke.isPen, pts[i - 1], pts[i], i, den);
            } else if (stroke.brush === 'soft') {
              if (i >= 2) {
                drawSoftBrushSegment(ctx, '#000000', stroke.size, op, hard, stroke.isPen, pts[i - 2], pts[i - 1], pts[i], den);
              } else {
                drawSoftBrushSegment(ctx, '#000000', stroke.size, op, hard, stroke.isPen, pts[i - 1], pts[i], undefined, den);
              }
            } else if (stroke.brush === 'oil') {
              drawOilBrushSegment(
                ctx,
                '#000000',
                '#000000',
                stroke.size,
                op,
                den,
                stroke.isPen,
                pts[i - 1],
                pts[i],
                stroke.textureGrain ?? 0.4,
                i
              );
            } else if (stroke.brush === 'denseSketch') {
              drawDenseSketchSegment(
                ctx,
                '#000000',
                '#000000',
                stroke.size,
                op,
                den,
                hard,
                stroke.textureGrain ?? 0.32,
                stroke.isPen,
                pts[i - 1],
                pts[i],
                i
              );
            } else if (stroke.brush === 'fountain') {
              if (i >= 2) {
                drawBallpointSegment(ctx, '#000000', stroke.size, op, stroke.isPen, pts[i - 2], pts[i - 1], pts[i], den);
              } else {
                drawBallpointSegment(ctx, '#000000', stroke.size, op, stroke.isPen, pts[i - 1], pts[i], undefined, den);
              }
            } else {
              const eraseWidth =
                stroke.brush === 'highlighter' ? Math.max(12, stroke.size * 2.6) : stroke.size;
              drawEraserSegment(
                ctx,
                eraseWidth,
                pts[i - 1],
                pts[i],
                stroke.opacity ?? 1,
                stroke.density ?? 1,
                stroke.hardness ?? 0.85,
                stroke.isPen
              );
            }
          }
          ctx.restore();
        }
        return;
      }

      // Resolve optional Artboard Frame clip if the active sketch layer lives inside a Frame
      const activeLayerObj = layers.find((l) => l.id === (stroke.layerId ?? activeLayerId));
      const clipFrame = activeLayerObj?.frameId
        ? items.find((it) => it.id === activeLayerObj.frameId && it.type === 'frame')
        : null;

      // Soft Brush (Airbrush): accumulate pure-black alpha mask on offscreen scratch canvas,
      // then tint ONCE with exact #RRGGBB onto liveCanvas so rainbow rings NEVER appear even live!
      if (stroke.brush === 'soft' && !stroke.isEraser) {
        const live = liveCanvasRef.current;
        if (live && live.width > 0 && live.height > 0) {
          let mask = liveSoftMaskRef.current;
          if (!mask) {
            mask = document.createElement('canvas');
            liveSoftMaskRef.current = mask;
          }
          if (mask.width !== live.width || mask.height !== live.height) {
            mask.width = live.width;
            mask.height = live.height;
          }
          const mCtx = mask.getContext('2d');
          const lCtx = live.getContext('2d');
          if (mCtx && lCtx) {
            const { dpr, offsetX, offsetY } = canvasRectRef.current;
            mCtx.save();
            mCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
            mCtx.translate(viewport.x + offsetX, viewport.y + offsetY);
            mCtx.scale(viewport.zoom, viewport.zoom);
            if (clipFrame) {
              mCtx.beginPath();
              mCtx.rect(clipFrame.x, clipFrame.y, clipFrame.width, clipFrame.height);
              mCtx.clip();
            }
            if (stroke.clipRegion && stroke.clipRegion.length > 0) {
              traceSelectionPath(mCtx, stroke.clipRegion);
              mCtx.clip('evenodd');
            }
            const op = stroke.opacity ?? 1;
            const den = stroke.density ?? 1;
            const hard = stroke.hardness ?? 0.4;
            for (let i = Math.max(1, startIndex); i < pts.length; i++) {
              if (i >= 2) {
                drawSoftBrushSegment(mCtx, '#000000', stroke.size, op, hard, stroke.isPen, pts[i - 2], pts[i - 1], pts[i], den);
              } else {
                drawSoftBrushSegment(mCtx, '#000000', stroke.size, op, hard, stroke.isPen, pts[i - 1], pts[i], undefined, den);
              }
            }
            mCtx.restore();

            // Copy pure alpha mask to target (liveAlphaScratch when Alpha Lock is ON, else liveCanvas) and tint ONCE!
            if (stroke.alphaLocked) {
              let scratch = liveAlphaScratchRef.current;
              if (!scratch) {
                scratch = document.createElement('canvas');
                liveAlphaScratchRef.current = scratch;
              }
              if (scratch.width !== live.width || scratch.height !== live.height) {
                scratch.width = live.width;
                scratch.height = live.height;
              }
              const sCtx = scratch.getContext('2d');
              if (sCtx) {
                sCtx.save();
                sCtx.setTransform(1, 0, 0, 1, 0, 0);
                sCtx.clearRect(0, 0, scratch.width, scratch.height);
                sCtx.drawImage(mask, 0, 0);
                sCtx.globalCompositeOperation = 'source-in';
                sCtx.fillStyle = stroke.color;
                sCtx.fillRect(0, 0, scratch.width, scratch.height);
                sCtx.restore();
                blitAlphaLockedPreview(stroke.layerId ?? activeLayerId, scratch);
              }
            } else {
              lCtx.save();
              lCtx.setTransform(1, 0, 0, 1, 0, 0);
              lCtx.clearRect(0, 0, live.width, live.height);
              lCtx.drawImage(mask, 0, 0);
              lCtx.globalCompositeOperation = 'source-in';
              lCtx.fillStyle = stroke.color;
              lCtx.fillRect(0, 0, live.width, live.height);
              if (activeLayerObj?.clippedToBelow) {
                let baseCache: HTMLCanvasElement | null = null;
                for (const r of flattenedRenderTree) {
                  if (r.kind !== 'layer') continue;
                  if (r.id === (stroke.layerId ?? activeLayerId)) break;
                  if (!(r.data as { clippedToBelow?: boolean }).clippedToBelow && r.effectiveVisible) {
                    baseCache = layerCacheRef.current.get(r.id) ?? null;
                  }
                }
                if (baseCache) {
                  lCtx.globalCompositeOperation = 'destination-in';
                  lCtx.drawImage(baseCache, 0, 0);
                }
              }
              lCtx.restore();
            }
          }
        }
        return;
      }

      // O(1) instant incremental drawing for Ballpoint, Pencil, Dense Sketch & Impasto Oil!
      if (
        stroke.brush === 'pencil' ||
        stroke.brush === 'fountain' ||
        stroke.brush === 'oil' ||
        stroke.brush === 'denseSketch'
      ) {
        const live = liveCanvasRef.current;
        let targetCanvas: HTMLCanvasElement | null = live;
        if (stroke.alphaLocked && live && live.width > 0 && live.height > 0) {
          let scratch = liveAlphaScratchRef.current;
          if (!scratch) {
            scratch = document.createElement('canvas');
            liveAlphaScratchRef.current = scratch;
          }
          if (scratch.width !== live.width || scratch.height !== live.height) {
            scratch.width = live.width;
            scratch.height = live.height;
          }
          targetCanvas = scratch;
        }
        const ctx = targetCanvas?.getContext('2d');
        if (ctx && targetCanvas) {
          const { dpr, offsetX, offsetY } = canvasRectRef.current;
          ctx.save();
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.translate(viewport.x + offsetX, viewport.y + offsetY);
          ctx.scale(viewport.zoom, viewport.zoom);
          if (clipFrame) {
            ctx.beginPath();
            ctx.rect(clipFrame.x, clipFrame.y, clipFrame.width, clipFrame.height);
            ctx.clip();
          }
          if (stroke.clipRegion && stroke.clipRegion.length > 0) {
            traceSelectionPath(ctx, stroke.clipRegion);
            ctx.clip('evenodd');
          }
          const op = stroke.opacity ?? 1;
          const den = stroke.density ?? 1;
          const hard = stroke.hardness ?? 0.4;
          for (let i = Math.max(1, startIndex); i < pts.length; i++) {
            if (stroke.brush === 'pencil') {
              drawPencilSegment(ctx, stroke.color, stroke.size, op, stroke.isPen, pts[i - 1], pts[i], i, den);
            } else if (stroke.brush === 'fountain') {
              if (i >= 2) {
                drawBallpointSegment(ctx, stroke.color, stroke.size, op, stroke.isPen, pts[i - 2], pts[i - 1], pts[i], den);
              } else {
                drawBallpointSegment(ctx, stroke.color, stroke.size, op, stroke.isPen, pts[i - 1], pts[i], undefined, den);
              }
            } else if (stroke.brush === 'oil') {
              const c0 = stroke.oilColors?.[i - 1] ?? stroke.color;
              const c1 = stroke.oilColors?.[i] ?? c0;
              drawOilBrushSegment(
                ctx,
                c0,
                c1,
                stroke.size,
                op,
                den,
                stroke.isPen,
                pts[i - 1],
                pts[i],
                stroke.textureGrain ?? 0.4,
                i
              );
            } else if (stroke.brush === 'denseSketch') {
              const c0 = stroke.oilColors?.[i - 1] ?? stroke.color;
              const c1 = stroke.oilColors?.[i] ?? c0;
              const startTaper = Math.min(1, (i + 0.5) / 4);
              drawDenseSketchSegment(
                ctx,
                c0,
                c1,
                stroke.size,
                op,
                den,
                hard,
                stroke.textureGrain ?? 0.32,
                stroke.isPen,
                pts[i - 1],
                pts[i],
                i,
                0.35 + startTaper * 0.65
              );
            } else {
              if (i >= 2) {
                drawSoftBrushSegment(ctx, stroke.color, stroke.size, op, hard, stroke.isPen, pts[i - 2], pts[i - 1], pts[i], den);
              } else {
                drawSoftBrushSegment(ctx, stroke.color, stroke.size, op, hard, stroke.isPen, pts[i - 1], pts[i], undefined, den);
              }
            }
          }
          ctx.restore();
          // Real-time Alpha Lock or Clipping Mask preview!
          if (stroke.alphaLocked) {
            blitAlphaLockedPreview(stroke.layerId ?? activeLayerId, targetCanvas);
          } else if (activeLayerObj?.clippedToBelow) {
            let baseCache: HTMLCanvasElement | null = null;
            for (const r of flattenedRenderTree) {
              if (r.kind !== 'layer') continue;
              if (r.id === (stroke.layerId ?? activeLayerId)) break;
              if (!(r.data as { clippedToBelow?: boolean }).clippedToBelow && r.effectiveVisible) {
                baseCache = layerCacheRef.current.get(r.id) ?? null;
              }
            }
            if (baseCache) {
              ctx.save();
              ctx.setTransform(1, 0, 0, 1, 0, 0);
              ctx.globalCompositeOperation = 'destination-in';
              ctx.drawImage(baseCache, 0, 0);
              ctx.restore();
            }
          }
        }
      } else {
        // Highlighter & Dotted: draw ONLY the 1 active stroke on liveCanvas!
        redrawLiveFull();
      }
    }
  };

  const handlePointerUp = () => {
    oilMixRef.current = null;

    if (rotateCanvasRef.current) {
      rotateCanvasRef.current = null;
      return;
    }

    if (liquifyRef.current) {
      const liq = liquifyRef.current;
      if (liq.rafId !== null) cancelAnimationFrame(liq.rafId);
      liquifyRef.current = null;
      if (liq.moved && liq.dirtyMaxX >= liq.dirtyMinX && liq.dirtyMaxY >= liq.dirtyMinY) {
        const { width, height, outImgData } = liq.session;
        const pad = 4;
        const rx = Math.max(0, liq.dirtyMinX - pad);
        const ry = Math.max(0, liq.dirtyMinY - pad);
        const rw = Math.min(width - rx, liq.dirtyMaxX - rx + 1 + pad * 2);
        const rh = Math.min(height - ry, liq.dirtyMaxY - ry + 1 + pad * 2);

        if (rw > 0 && rh > 0) {
          // 1) Save pre-liquify bitmap snapshot to Undo cache for instant 0.2ms Ctrl+Z!
          const lc = layerCacheRef.current.get(liq.layerId);
          const vpKey = `${viewport.x.toFixed(2)},${viewport.y.toFixed(2)},${viewport.zoom.toFixed(4)}`;
          if (lc) {
            const prevSig = layerSigRef.current.get(liq.layerId) ?? '0:';
            const snapKey = `${vpKey}|${liq.layerId}|${prevSig}`;
            if (!layerUndoCacheRef.current.has(snapKey)) {
              const copy = document.createElement('canvas');
              copy.width = lc.width;
              copy.height = lc.height;
              copy.getContext('2d')?.drawImage(lc, 0, 0);
              layerUndoCacheRef.current.set(snapKey, copy);
            }
            // Write finished warped pixels straight into active layer cache (0ms!)
            lc.getContext('2d')?.putImageData(outImgData, 0, 0, rx, ry, rw, rh);
          }

          // 2) Crop warped region directly from updated layer cache (no full-screen temp canvas!)
          const crop = document.createElement('canvas');
          crop.width = rw;
          crop.height = rh;
          if (lc) {
            crop.getContext('2d')?.drawImage(lc, rx, ry, rw, rh, 0, 0, rw, rh);
          }

          const { dpr, offsetX, offsetY } = canvasRectRef.current;
          const wx = ((rx - offsetX * dpr) / dpr - viewport.x) / viewport.zoom;
          const wy = ((ry - offsetY * dpr) / dpr - viewport.y) / viewport.zoom;
          const ww = rw / dpr / viewport.zoom;
          const wh = rh / dpr / viewport.zoom;

          // Exact 1:1 cutRect matching (wx, wy, ww, wh) — zero overlap so Liquify NEVER leaves rectangular box seams!
          const cutRect: SelectionRegion = [
            [
              [
                [wx, wy],
                [wx + ww, wy],
                [wx + ww, wy + wh],
                [wx, wy + wh],
                [wx, wy],
              ],
            ],
          ];

          // 3) Register cropped canvas immediately (0ms!) so we NEVER block on PNG encoding!
          const tempKey = `mem-liq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          registerStampCanvas(tempKey, crop);
          const stampId = commitLiquifyRegion(cutRect, {
            dataUrl: tempKey,
            x: wx,
            y: wy,
            width: ww,
            height: wh,
            replaceRect: true,
          });

          // 4) Sync cache meta & layer signature synchronously so redrawStatic does 0ms work on release!
          const allStrokes = useCanvasStore.getState().strokes;
          const fallbackId = layers[0]?.id ?? 'layer-1';
          const layerCount = allStrokes.filter((st) => (st.layerId ?? fallbackId) === liq.layerId).length;
          const nextSig = `${layerCount}:${stampId}`;
          layerSigRef.current.set(liq.layerId, nextSig);
          cacheMetaRef.current = {
            ...cacheMetaRef.current,
            strokeCount: allStrokes.length,
            lastStrokeId: stampId,
            vpKey,
          };

          // 5) Encode PNG dataUrl asynchronously in the background for IndexedDB persistence!
          setTimeout(() => {
            const realDataUrl = crop.toDataURL('image/png');
            registerStampCanvas(realDataUrl, crop);
            patchStrokeStampUrl(stampId, realDataUrl);
          }, 30);
        }
      }
      return;
    }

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

    if (cutoutDrawingRef.current) {
      cutoutDrawingRef.current = false;
      const cur = cutoutDraftRef.current;
      if (cur && cur.points.length >= 3) {
        let resolvedId = cur.imageId;
        if (!resolvedId) {
          for (const [px, py] of cur.points) {
            const hit = findTopImageAtWorld(px, py);
            if (hit) {
              resolvedId = hit.id;
              break;
            }
          }
        }
        if (resolvedId) {
          const combined = combineSelection(cur.region, cur.points, cur.activeOp);
          if (combined.length === 0 && !cur.editingBackup) {
            cutoutDraftRef.current = null;
            setCutoutDraft(null);
            setCutoutOp('replace');
          } else {
            const closedDraft = {
              ...cur,
              imageId: resolvedId,
              region: combined,
              history: [...cur.history.slice(-19), cur.region],
              points: [],
              closed: combined.length > 0,
              hoverPt: null,
            };
            cutoutDraftRef.current = closedDraft;
            setCutoutDraft(closedDraft);
            if (combined.length > 0 && cutoutOp === 'replace') setCutoutOp('add');
          }
        } else {
          if (cur.region.length > 0) {
            const restored = { ...cur, points: [], closed: true, hoverPt: null };
            cutoutDraftRef.current = restored;
            setCutoutDraft(restored);
          } else {
            cutoutDraftRef.current = null;
            setCutoutDraft(null);
            showToast('Trace over any reference image to cut it out');
          }
        }
      } else if (cur && cur.region.length > 0) {
        const restored = { ...cur, points: [], closed: true, hoverPt: null };
        cutoutDraftRef.current = restored;
        setCutoutDraft(restored);
      } else {
        cutoutDraftRef.current = null;
        setCutoutDraft(null);
      }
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

    if (frameDrawRef.current) {
      const fd = frameDrawRef.current;
      frameDrawRef.current = null;
      setFrameDraw(null);
      const w = Math.abs(fd.currX - fd.startX);
      const h = Math.abs(fd.currY - fd.startY);
      // Click (< 12 screen px drag) => drop selected preset size; Drag => create custom-sized frame!
      if (Math.hypot(w, h) * viewport.zoom < 12) {
        addFrame(fd.startX, fd.startY);
      } else {
        addFrame(Math.min(fd.startX, fd.currX), Math.min(fd.startY, fd.currY), undefined, {
          width: Math.max(40, Math.round(w)),
          height: Math.max(40, Math.round(h)),
          topLeft: true,
        });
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

          const vpKey = `${viewport.x.toFixed(2)},${viewport.y.toFixed(2)},${viewport.zoom.toFixed(4)}`;
          const layerStrokesBefore = strokes.filter(
            (st) => (st.layerId ?? fallbackLayerId) === targetLayerId
          );
          const prevSig = `${layerStrokesBefore.length}:${layerStrokesBefore.length > 0 ? layerStrokesBefore[layerStrokesBefore.length - 1].id : ''}`;
          const prevSnapKey = `${vpKey}|${targetLayerId}|${prevSig}`;

          // 1) Save PRE-stroke bitmap snapshot BEFORE blitting liveCanvas so 1st Ctrl+Z is instant & exact!
          if (!layerUndoCacheRef.current.has(prevSnapKey)) {
            if (layerUndoCacheRef.current.size >= 14) {
              const oldest = layerUndoCacheRef.current.keys().next().value;
              if (oldest) layerUndoCacheRef.current.delete(oldest);
            }
            const preCopy = document.createElement('canvas');
            preCopy.width = lc.width;
            preCopy.height = lc.height;
            preCopy.getContext('2d')?.drawImage(lc, 0, 0);
            layerUndoCacheRef.current.set(prevSnapKey, preCopy);
          }

          // 2) Blit finished stroke synchronously into layer cache (respecting Alpha Lock via source-atop!)
          const lCtx = lc.getContext('2d');
          const commitSource =
            finished.alphaLocked && liveAlphaScratchRef.current ? liveAlphaScratchRef.current : live;
          if (lCtx && commitSource) {
            lCtx.save();
            lCtx.setTransform(1, 0, 0, 1, 0, 0);
            if (finished.alphaLocked) {
              lCtx.globalCompositeOperation = 'source-atop';
            }
            lCtx.drawImage(commitSource, 0, 0);
            lCtx.restore();
          }
          compositeVisibleLayers();
          clearLiveCanvas();

          // 3) Sync layerSigRef + save POST-stroke snapshot (for instant Ctrl+Y Redo!)
          const nextSig = `${layerStrokesBefore.length + 1}:${finished.id}`;
          layerSigRef.current.set(targetLayerId, nextSig);
          const nextSnapKey = `${vpKey}|${targetLayerId}|${nextSig}`;
          if (layerUndoCacheRef.current.size >= 14) {
            const oldest = layerUndoCacheRef.current.keys().next().value;
            if (oldest) layerUndoCacheRef.current.delete(oldest);
          }
          const postCopy = document.createElement('canvas');
          postCopy.width = lc.width;
          postCopy.height = lc.height;
          postCopy.getContext('2d')?.drawImage(lc, 0, 0);
          layerUndoCacheRef.current.set(nextSnapKey, postCopy);

          // Mark cache as already up-to-date for this stroke so redrawStatic skips redundant re-render!
          cacheMetaRef.current = {
            ...cacheMetaRef.current,
            strokeCount: strokes.length + 1,
            lastStrokeId: finished.id,
            vpKey,
          };
        }
        addStroke(finished);
        // Symmetry Mirror Ruler: also commit mirrored stroke across the active axis!
        if (symmetryAxis !== 'off' && symmetryPos) {
          const mirroredPoints: StrokePoint[] = finished.points.map(([px, py, pr]) =>
            symmetryAxis === 'vertical'
              ? [2 * symmetryPos.x - px, py, pr]
              : [px, 2 * symmetryPos.y - py, pr]
          );
          const mirroredStroke: StrokeItem = {
            ...finished,
            id: `${finished.id}-sym`,
            points: mirroredPoints,
          };
          addStroke(mirroredStroke);
        }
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

    // 0. Native .sparkie Project file dropped
    const droppedFiles = Array.from(e.dataTransfer.files);
    const sparkieFile = droppedFiles.find(
      (f) =>
        f.name.toLowerCase().endsWith('.sparkie') ||
        (f.name.toLowerCase().endsWith('.json') && f.type === 'application/json')
    );
    if (sparkieFile) {
      void (async () => {
        try {
          const text = await sparkieFile.text();
          const project = parseSparkieProject(text);
          await importSparkieProject(project, sparkieFile.name);
        } catch (err: any) {
          showToast(err?.message || 'Could not load .sparkie project');
        }
      })();
      return;
    }

    // 1. Local image files dragged from Windows Explorer
    const files = droppedFiles.filter((f) => f.type.startsWith('image/'));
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
      : (isBrushTool(tool) || tool === 'eraser' || tool === 'liquify') && brushCursorStyle === 'crosshair'
      ? 'cursor-sparkie-crosshair'
      : (isBrushTool(tool) || tool === 'eraser' || tool === 'liquify') && brushCursorStyle === 'arrow'
      ? 'cursor-sparkie-select'
      : showToolIconCursor && tool === 'bucket'
      ? 'cursor-sparkie-bucket'
      : showToolIconCursor && tool === 'cutout'
      ? 'cursor-sparkie-cutout'
      : showToolIconCursor && tool === 'lasso'
      ? 'cursor-sparkie-lasso'
      : showToolIconCursor && tool === 'note'
      ? 'cursor-sparkie-note'
      : showToolIconCursor && tool === 'palette'
      ? 'cursor-sparkie-palette'
      : showToolIconCursor && tool === 'frame'
      ? 'cursor-sparkie-frame'
      : tool === 'note' || tool === 'palette' || tool === 'lasso' || tool === 'bucket' || tool === 'cutout' || tool === 'frame'
      ? 'cursor-sparkie-draw'
      : tool === 'text'
      ? 'cursor-text'
      : 'cursor-sparkie-select';

  return (
    <div
      ref={containerRef}
      data-sparkie-canvas="true"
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
      {/* Hidden composite canvas used for fast Alt-eyedropper pixel sampling */}
      <canvas
        ref={staticCanvasRef}
        className="absolute pointer-events-none opacity-0"
        style={{
          zIndex: 0,
          left: `-${canvasRectRef.current.offsetX}px`,
          top: `-${canvasRectRef.current.offsetY}px`,
          width: `${canvasRectRef.current.overscanW}px`,
          height: `${canvasRectRef.current.overscanH}px`,
        }}
      />
      <canvas ref={backStaticCanvasRef} className="hidden" />

      {/* Mirrorable & Rotatable Visual Stage (Press F to flip, Hold R + Drag to rotate like CSP!) */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          transform:
            [
              canvasFlippedX ? 'scaleX(-1)' : '',
              canvasRotation !== 0 ? `rotate(${canvasRotation}deg)` : '',
            ]
              .filter(Boolean)
              .join(' ') || undefined,
        }}
      >
        {/* True CSP Interleaved Render Stack: Sketch Layers & Board Items at their exact tree z-index! */}
        {renderGroups.map((group) => {
          if (group.kind === 'layer') {
            return (
              <canvas
                key={`sketch-canvas-${group.layerId}`}
                ref={(el) => {
                  if (el) layerDomRefs.current.set(group.layerId, el);
                  else layerDomRefs.current.delete(group.layerId);
                }}
                className="absolute pointer-events-none"
                style={{
                  zIndex: group.z,
                  left: `-${canvasRectRef.current.offsetX}px`,
                  top: `-${canvasRectRef.current.offsetY}px`,
                  width: `${canvasRectRef.current.overscanW}px`,
                  height: `${canvasRectRef.current.overscanH}px`,
                  mixBlendMode: group.blendMode as React.CSSProperties['mixBlendMode'],
                }}
              />
            );
          }
          return (
            <div
              key={group.key}
              className="absolute inset-0 origin-top-left pointer-events-none"
              style={{
                zIndex: group.z,
                transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
              }}
            >
              {group.items.map((item) => {
                if (item.type === 'image') return <ImageCard key={item.id} item={item} />;
                if (item.type === 'note') return <NoteCard key={item.id} item={item} />;
                if (item.type === 'swatch') return <SwatchCard key={item.id} item={item} />;
                if (item.type === 'text') return <TextCard key={item.id} item={item} />;
                if (item.type === 'frame') return <FrameCard key={item.id} item={item} />;
                return <PaletteCard key={item.id} item={item} />;
              })}
            </div>
          );
        })}

        {/* Interactive CSP Free Transform Bounding Box Overlay */}
        {transformSession && (
          <div
            className="absolute inset-0 origin-top-left pointer-events-none"
            style={{
              zIndex: 920,
              transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
            }}
          >
            {(() => {
              const s = transformSession;
              const inv = Math.max(0.55, Math.min(2.2, 1 / viewport.zoom));
              const beginHandle = (
                mode: 'move' | 'rotate' | 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'e' | 'w',
                e: React.PointerEvent
              ) => {
                e.stopPropagation();
                e.preventDefault();
                const w = screenToWorld(e.clientX, e.clientY);
                const startAngle = Math.atan2(w.y - s.cy, w.x - s.cx);
                const orig = { ...s };
                transformDragRef.current = {
                  mode,
                  startWorldX: w.x,
                  startWorldY: w.y,
                  startAngle,
                  orig,
                };

                const onMove = (ev: PointerEvent) => {
                  const td = transformDragRef.current;
                  if (!td) return;
                  const cur = screenToWorld(ev.clientX, ev.clientY);
                  const dx = cur.x - td.startWorldX;
                  const dy = cur.y - td.startWorldY;
                  let next = { ...td.orig };

                  if (td.mode === 'move') {
                    next.cx = td.orig.cx + dx;
                    next.cy = td.orig.cy + dy;
                  } else if (td.mode === 'rotate') {
                    const ang = Math.atan2(cur.y - td.orig.cy, cur.x - td.orig.cx);
                    let rot = td.orig.rotation + (ang - td.startAngle);
                    if (ev.shiftKey) {
                      const step = Math.PI / 12; // 15° snap
                      rot = Math.round(rot / step) * step;
                    }
                    next.rotation = rot;
                  } else {
                    // Project pointer delta into the box's rotated local frame for natural scaling!
                    const cos = Math.cos(-td.orig.rotation);
                    const sin = Math.sin(-td.orig.rotation);
                    const ldx = dx * cos - dy * sin;
                    const ldy = dx * sin + dy * cos;
                    const sxDir = td.mode.includes('e') ? 1 : td.mode.includes('w') ? -1 : 0;
                    const syDir = td.mode.includes('s') ? 1 : td.mode.includes('n') ? -1 : 0;

                    let newW = Math.max(12, td.orig.width + sxDir * ldx * 2);
                    let newH = Math.max(12, td.orig.height + syDir * ldy * 2);
                    if (ev.shiftKey && sxDir !== 0 && syDir !== 0) {
                      const ratio = td.orig.width / Math.max(1, td.orig.height);
                      newH = Math.max(12, newW / ratio);
                    }
                    next.width = newW;
                    next.height = newH;
                  }

                  transformSessionRef.current = next;
                  setTransformSession(next);
                  renderTransformLive(next);
                };

                const onUp = () => {
                  transformDragRef.current = null;
                  window.removeEventListener('pointermove', onMove);
                  window.removeEventListener('pointerup', onUp);
                };

                window.addEventListener('pointermove', onMove);
                window.addEventListener('pointerup', onUp);
              };

              const handleSize = 10 * inv;
              const handles: {
                mode: 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'e' | 'w';
                left: string;
                top: string;
                cursor: string;
              }[] = [
                { mode: 'nw', left: '0%', top: '0%', cursor: 'nwse-resize' },
                { mode: 'n', left: '50%', top: '0%', cursor: 'ns-resize' },
                { mode: 'ne', left: '100%', top: '0%', cursor: 'nesw-resize' },
                { mode: 'e', left: '100%', top: '50%', cursor: 'ew-resize' },
                { mode: 'se', left: '100%', top: '100%', cursor: 'nwse-resize' },
                { mode: 's', left: '50%', top: '100%', cursor: 'ns-resize' },
                { mode: 'sw', left: '0%', top: '100%', cursor: 'nesw-resize' },
                { mode: 'w', left: '0%', top: '50%', cursor: 'ew-resize' },
              ];

              return (
                <div
                  onPointerDown={(e) => beginHandle('move', e)}
                  className="absolute pointer-events-auto cursor-move"
                  style={{
                    left: s.cx - s.width / 2,
                    top: s.cy - s.height / 2,
                    width: s.width,
                    height: s.height,
                    transform: `rotate(${s.rotation}rad)`,
                    boxShadow: `0 0 0 ${1.5 * inv}px var(--accent)`,
                    background: 'rgba(229, 115, 153, 0.04)',
                  }}
                >
                  {/* Rotation Lollipop Handle */}
                  <div
                    className="absolute left-1/2 -translate-x-1/2 flex flex-col items-center pointer-events-auto"
                    style={{ bottom: '100%' }}
                  >
                    <div
                      onPointerDown={(e) => beginHandle('rotate', e)}
                      className="rounded-full border-2 shadow-md cursor-grab active:cursor-grabbing"
                      style={{
                        width: 12 * inv,
                        height: 12 * inv,
                        background: '#FFFFFF',
                        borderColor: 'var(--accent)',
                      }}
                      title="Drag to rotate (Hold Shift for 15° snap)"
                    />
                    <div
                      style={{
                        width: 1.5 * inv,
                        height: 18 * inv,
                        background: 'var(--accent)',
                      }}
                    />
                  </div>

                  {/* 8 Corner & Edge Scale Handles */}
                  {handles.map((h) => (
                    <div
                      key={h.mode}
                      onPointerDown={(e) => beginHandle(h.mode, e)}
                      className="absolute rounded-sm border-2 shadow-sm pointer-events-auto"
                      style={{
                        left: h.left,
                        top: h.top,
                        width: handleSize,
                        height: handleSize,
                        transform: 'translate(-50%, -50%)',
                        background: '#FFFFFF',
                        borderColor: 'var(--accent)',
                        cursor: h.cursor,
                      }}
                      title="Drag to scale (Hold Shift to lock aspect ratio)"
                    />
                  ))}
                </div>
              );
            })()}
          </div>
        )}

        {/* Multi-Select Marquee Box */}
        {marquee && (
          <div
            className="absolute inset-0 origin-top-left pointer-events-none"
            style={{
              zIndex: 900,
              transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
            }}
          >
            <div
              className="absolute pointer-events-none rounded-xl border-2 border-dashed"
              style={{
                left: Math.min(marquee.startX, marquee.currX),
                top: Math.min(marquee.startY, marquee.currY),
                width: Math.abs(marquee.currX - marquee.startX),
                height: Math.abs(marquee.currY - marquee.startY),
                borderColor: 'var(--accent)',
                background: 'var(--accent-soft)',
              }}
            />
          </div>
        )}

        {/* Live Drag-to-Create Custom Frame Preview */}
        {frameDraw &&
          Math.hypot(frameDraw.currX - frameDraw.startX, frameDraw.currY - frameDraw.startY) *
            viewport.zoom >=
            12 && (
            <div
              className="absolute inset-0 origin-top-left pointer-events-none"
              style={{
                zIndex: 905,
                transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
              }}
            >
              <div
                className="absolute pointer-events-none rounded-sm border-2 border-dashed flex items-end justify-end p-1.5"
                style={{
                  left: Math.min(frameDraw.startX, frameDraw.currX),
                  top: Math.min(frameDraw.startY, frameDraw.currY),
                  width: Math.abs(frameDraw.currX - frameDraw.startX),
                  height: Math.abs(frameDraw.currY - frameDraw.startY),
                  borderColor: 'var(--accent)',
                  background: 'rgba(255, 255, 255, 0.55)',
                }}
              >
                <span
                  className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md text-white shadow-sm"
                  style={{
                    background: 'var(--accent)',
                    transform: `scale(${Math.max(0.65, Math.min(2, 1 / viewport.zoom))})`,
                    transformOrigin: 'bottom right',
                  }}
                >
                  {Math.max(40, Math.round(Math.abs(frameDraw.currX - frameDraw.startX)))} ×{' '}
                  {Math.max(40, Math.round(Math.abs(frameDraw.currY - frameDraw.startY)))}
                </span>
              </div>
            </div>
          )}

        {/* Ultra-Low-Latency Live Active Stroke Canvas (sits right at the active sketch layer's z-index!) */}
        <canvas
          ref={liveCanvasRef}
          className="absolute pointer-events-none"
          style={{
            zIndex: activeLayerRow ? activeLayerRow.effectiveZ : 500,
            left: `-${canvasRectRef.current.offsetX}px`,
            top: `-${canvasRectRef.current.offsetY}px`,
            width: `${canvasRectRef.current.overscanW}px`,
            height: `${canvasRectRef.current.overscanH}px`,
            mixBlendMode: (() => {
              const bm = (activeLayerRow?.data as { blendMode?: string } | undefined)?.blendMode ?? 'normal';
              return (bm === 'lighter' ? 'plus-lighter' : bm) as React.CSSProperties['mixBlendMode'];
            })(),
          }}
        />

        {/* Live Canvas Highlight Halo when hovering a Board Item in the Selection Preview Popover */}
        {tool === 'select' && hoveredPreviewItemId && (() => {
          const hIt = items.find((it) => it.id === hoveredPreviewItemId);
          if (!hIt) return null;
          return (
            <div
              className="absolute inset-0 origin-top-left pointer-events-none"
              style={{
                zIndex: 913,
                transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
              }}
            >
              <div
                className="absolute rounded-2xl pointer-events-none transition-all"
                style={{
                  left: hIt.x - 4,
                  top: hIt.y - 4,
                  width: hIt.width + 8,
                  height: hIt.height + 8,
                  transform: hIt.rotation ? `rotate(${hIt.rotation}deg)` : undefined,
                  border: `${2.5 / viewport.zoom}px solid #FF5C93`,
                  background: 'rgba(255, 92, 147, 0.14)',
                  boxShadow: `0 0 0 ${4 / viewport.zoom}px rgba(255, 92, 147, 0.25)`,
                }}
              />
            </div>
          );
        })()}

        {/* Selected Strokes Bounding Box Overlay (drag to move selected strokes losslessly!) */}
        {tool === 'select' && selectedStrokeIds.length > 0 && (() => {
          const selSet = new Set(selectedStrokeIds);
          let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
          for (const st of strokes) {
            if (!selSet.has(st.id)) continue;
            if (st.stamp) {
              minX = Math.min(minX, st.stamp.x);
              minY = Math.min(minY, st.stamp.y);
              maxX = Math.max(maxX, st.stamp.x + st.stamp.width);
              maxY = Math.max(maxY, st.stamp.y + st.stamp.height);
            } else {
              const pad = Math.max(4, st.size * 0.6);
              for (const [px, py] of st.points) {
                if (px - pad < minX) minX = px - pad;
                if (px + pad > maxX) maxX = px + pad;
                if (py - pad < minY) minY = py - pad;
                if (py + pad > maxY) maxY = py + pad;
              }
            }
          }
          if (!Number.isFinite(minX)) return null;
          return (
            <div
              className="absolute inset-0 origin-top-left pointer-events-none"
              style={{
                zIndex: 912,
                transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
              }}
            >
              <div
                onPointerDown={(e) => {
                  if (e.button !== 0) return;
                  e.stopPropagation();
                  e.preventDefault();
                  let prevWorld = screenToWorld(e.clientX, e.clientY);
                  let saved = false;
                  const ids = [...useCanvasStore.getState().selectedStrokeIds];
                  const onMove = (ev: PointerEvent) => {
                    const cur = screenToWorld(ev.clientX, ev.clientY);
                    const dx = cur.x - prevWorld.x;
                    const dy = cur.y - prevWorld.y;
                    if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) return;
                    if (!saved) {
                      pushHistory();
                      saved = true;
                    }
                    prevWorld = cur;
                    moveStrokes(ids, dx, dy);
                  };
                  const onUp = () => {
                    window.removeEventListener('pointermove', onMove);
                    window.removeEventListener('pointerup', onUp);
                  };
                  window.addEventListener('pointermove', onMove);
                  window.addEventListener('pointerup', onUp);
                }}
                className="absolute rounded-lg pointer-events-auto cursor-grab active:cursor-grabbing"
                style={{
                  left: minX - 4,
                  top: minY - 4,
                  width: Math.max(12, maxX - minX + 8),
                  height: Math.max(12, maxY - minY + 8),
                  border: `${1.6 / viewport.zoom}px dashed var(--accent)`,
                  background: 'rgba(229, 115, 153, 0.06)',
                }}
                title="Drag to move selected strokes • Del/Backspace to delete"
              />
              {/* Live Canvas Highlight Halo when hovering a stroke in the Selection Preview Popover */}
              {hoveredPreviewStrokeId && (() => {
                const hSt = strokes.find((s) => s.id === hoveredPreviewStrokeId);
                if (!hSt || hSt.points.length < 2) return null;
                return (
                  <svg className="absolute inset-0 w-full h-full pointer-events-none overflow-visible">
                    <polyline
                      points={hSt.points.map(([px, py]) => `${px},${py}`).join(' ')}
                      fill="none"
                      stroke="#FF5C93"
                      strokeWidth={Math.max(4 / viewport.zoom, hSt.size * 0.45)}
                      strokeOpacity={0.55}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                );
              })()}
            </div>
          );
        })()}

        {/* On-Canvas Dedicated Image Cutout — Boolean Lasso Overlay (New / + Add / - Subtract) */}
        {cutoutDraft && (cutoutDraft.region.length > 0 || cutoutDraft.points.length > 0) && (
          <div
            className="absolute inset-0 origin-top-left pointer-events-none"
            style={{
              zIndex: 918,
              transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
            }}
          >
            <svg className="absolute inset-0 w-full h-full pointer-events-none overflow-visible">
              {/* Completed Boolean Cutout Region (live-smoothed WYSIWYG preview matching extracted sticker 1:1!) */}
              {cutoutDraft.region.length > 0 && (() => {
                const d = smoothRegionToSvgPath(cutoutDraft.region, cutoutSmoothness);
                return (
                  <g>
                    <path
                      d={d}
                      fillRule="evenodd"
                      fill="rgba(255, 92, 147, 0.13)"
                      stroke="rgba(255, 255, 255, 0.92)"
                      strokeWidth={3 / viewport.zoom}
                    />
                    <path
                      d={d}
                      fillRule="evenodd"
                      fill="none"
                      stroke="#FF5C93"
                      strokeWidth={1.7 / viewport.zoom}
                      strokeDasharray={`${6 / viewport.zoom} ${4 / viewport.zoom}`}
                      className="marching-ants"
                    />
                  </g>
                );
              })()}

              {/* Live Active Trace Loop (Pink for New/+Add, Red dashed for -Subtract!) */}
              {cutoutDraft.points.length > 0 && (() => {
                const isSub = cutoutDraft.activeOp === 'subtract';
                const strokeColor = isSub ? '#EF4444' : '#FF5C93';
                const fillTint = isSub ? 'rgba(239, 68, 68, 0.14)' : 'rgba(255, 92, 147, 0.12)';
                const ptsList =
                  cutoutMode === 'polygon' && cutoutDraft.hoverPt
                    ? [...cutoutDraft.points, cutoutDraft.hoverPt]
                    : cutoutDraft.points;
                const ptsStr = ptsList.map((p) => `${p[0]},${p[1]}`).join(' ');
                return (
                  <g>
                    <polyline
                      points={ptsStr}
                      fill={fillTint}
                      stroke="#FFFFFF"
                      strokeWidth={3 / viewport.zoom}
                    />
                    <polyline
                      points={ptsStr}
                      fill="none"
                      stroke={strokeColor}
                      strokeWidth={1.8 / viewport.zoom}
                      strokeDasharray={`${5 / viewport.zoom} ${3 / viewport.zoom}`}
                    />
                    {cutoutMode === 'polygon' && (
                      <circle
                        cx={cutoutDraft.points[0][0]}
                        cy={cutoutDraft.points[0][1]}
                        r={5.5 / viewport.zoom}
                        fill={cutoutDraft.points.length >= 3 ? '#2ECC71' : strokeColor}
                        stroke="#FFFFFF"
                        strokeWidth={1.8 / viewport.zoom}
                      />
                    )}
                  </g>
                );
              })()}
            </svg>
          </div>
        )}

        {/* Draggable Symmetry Mirror Ruler Overlay */}
        {symmetryAxis !== 'off' && symmetryPos && (
          <div
            className="absolute inset-0 origin-top-left pointer-events-none"
            style={{
              zIndex: 915,
              transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
            }}
          >
            {symmetryAxis === 'vertical' ? (
              <div
                className="absolute top-[-10000px] bottom-[-10000px] border-l-2 border-dashed"
                style={{
                  left: symmetryPos.x,
                  borderColor: 'var(--accent)',
                  opacity: 0.75,
                }}
              />
            ) : (
              <div
                className="absolute left-[-10000px] right-[-10000px] border-t-2 border-dashed"
                style={{
                  top: symmetryPos.y,
                  borderColor: 'var(--accent)',
                  opacity: 0.75,
                }}
              />
            )}
            <div
              onPointerDown={(e) => {
                e.stopPropagation();
                e.preventDefault();
                const startWorld = screenToWorld(e.clientX, e.clientY);
                const orig = { ...symmetryPos };
                const onMove = (ev: PointerEvent) => {
                  const cur = screenToWorld(ev.clientX, ev.clientY);
                  setSymmetryPos({
                    x: Math.round(orig.x + (cur.x - startWorld.x)),
                    y: Math.round(orig.y + (cur.y - startWorld.y)),
                  });
                };
                const onUp = () => {
                  window.removeEventListener('pointermove', onMove);
                  window.removeEventListener('pointerup', onUp);
                };
                window.addEventListener('pointermove', onMove);
                window.addEventListener('pointerup', onUp);
              }}
              className="absolute pointer-events-auto cursor-grab active:cursor-grabbing px-2 py-0.5 rounded-full text-[10px] font-bold text-white shadow-md select-none"
              style={{
                left: symmetryPos.x,
                top: symmetryPos.y,
                background: 'var(--accent)',
                transform: `translate(-50%, -50%) scale(${Math.max(0.65, Math.min(2, 1 / viewport.zoom))})`,
              }}
              title="Drag to reposition Symmetry Mirror Axis"
            >
              {symmetryAxis === 'vertical' ? '│ Symmetry' : '─ Symmetry'}
            </div>
          </div>
        )}

        {/* CSP Unified Marching-Ants Lasso Selection Overlay */}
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
      </div>

      {/* Subtle Flipped / Rotated Indicator Pills (Click to restore) */}
      {(canvasFlippedX || canvasRotation !== 0) && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="fixed top-15 right-1/2 translate-x-1/2 z-40 flex items-center gap-1.5"
        >
          {canvasFlippedX && (
            <button
              type="button"
              onClick={toggleCanvasFlip}
              className="glass-panel px-3 py-1 rounded-full text-[11px] font-bold shadow-lg hover:opacity-85"
              style={{ background: 'var(--accent)', color: '#FFFFFF' }}
              title="Press F to restore normal orientation"
            >
              ⇄ Flipped (F)
            </button>
          )}
          {canvasRotation !== 0 && (
            <button
              type="button"
              onClick={resetCanvasRotation}
              className="glass-panel px-3 py-1 rounded-full text-[11px] font-bold shadow-lg hover:opacity-85"
              style={{ background: 'var(--accent)', color: '#FFFFFF' }}
              title="Click to reset canvas rotation to 0° (Hold R + Drag to rotate)"
            >
              ↻ {Math.round(canvasRotation)}° Reset
            </button>
          )}
        </div>
      )}

      {/* CSP-Style "Apply Transformation?" Confirmation Prompt when clicking outside Transform */}
      {transformPromptOpen && transformSession && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="fixed inset-0 z-[95] flex items-center justify-center bg-black/25 backdrop-blur-[1px]"
        >
          <div
            className="w-72 rounded-2xl border shadow-2xl p-4 flex flex-col gap-3"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex flex-col gap-1">
              <h3 className="text-xs font-bold" style={{ color: 'var(--text-main)' }}>
                Apply transformation?
              </h3>
              <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                Confirm your move, scale, or rotation changes to bake them onto the sketch layer.
              </p>
            </div>
            <div className="flex items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setTransformPromptOpen(false)}
                className="px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border hover:opacity-80"
                style={{
                  background: 'var(--bg-canvas)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-muted)',
                }}
              >
                Keep Editing
              </button>
              <button
                type="button"
                onClick={cancelTransformSession}
                className="px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border hover:text-red-500"
                style={{
                  background: 'var(--bg-canvas)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-main)',
                }}
              >
                Discard
              </button>
              <button
                type="button"
                onClick={commitTransformSession}
                className="px-3 py-1.5 rounded-xl text-[11px] font-bold text-white hover:opacity-90"
                style={{ background: 'var(--accent)' }}
              >
                Apply ↵
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Multi-Select / Stroke-Select Floating Bar + Expandable Visual Preview List */}
      {tool === 'select' &&
        (selectedIds.length > 1 || selectedStrokeIds.length > 0) &&
        !transformSession &&
        !cutoutDraft && (() => {
          const selItems = items.filter((it) => selectedIds.includes(it.id));
          const selStrokes = strokes.filter((st) => selectedStrokeIds.includes(st.id));
          const renderStrokeMiniSvg = (st: StrokeItem) => {
            if (st.points.length < 2) {
              const r = Math.max(2, Math.min(8, st.size * 0.15));
              return (
                <svg width="36" height="24" viewBox="0 0 36 24" className="shrink-0">
                  <circle cx="18" cy="12" r={r} fill={st.color} opacity={st.opacity ?? 1} />
                </svg>
              );
            }
            let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
            for (const [x, y] of st.points) {
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
            const padWorld = Math.max(4, st.size * 0.5);
            const bw = Math.max(1, maxX - minX + padWorld * 2);
            const bh = Math.max(1, maxY - minY + padWorld * 2);
            // Uniform aspect-preserving scale so the stroke shape is 100% faithful!
            const scale = Math.min(30 / bw, 18 / bh);
            const offX = (36 - (maxX - minX) * scale) / 2;
            const offY = (24 - (maxY - minY) * scale) / 2;
            const step = Math.max(1, Math.floor(st.points.length / 40));
            const pts: string[] = [];
            for (let i = 0; i < st.points.length; i += step) {
              const nx = offX + (st.points[i][0] - minX) * scale;
              const ny = offY + (st.points[i][1] - minY) * scale;
              pts.push(`${nx.toFixed(1)},${ny.toFixed(1)}`);
            }
            const last = st.points[st.points.length - 1];
            pts.push(`${(offX + (last[0] - minX) * scale).toFixed(1)},${(offY + (last[1] - minY) * scale).toFixed(1)}`);

            const isSoft = st.brush === 'soft';
            const isHi = st.brush === 'highlighter';
            const sw = Math.max(
              isSoft ? 3 : 1.1,
              Math.min(11, st.size * scale * (isHi ? 2.2 : isSoft ? 1.15 : 1))
            );
            const blurId = `sb-${st.id.replace(/[^a-zA-Z0-9]/g, '')}`;
            return (
              <svg width="36" height="24" viewBox="0 0 36 24" className="shrink-0 overflow-hidden">
                {isSoft && (
                  <defs>
                    <filter id={blurId} x="-40%" y="-40%" width="180%" height="180%">
                      <feGaussianBlur stdDeviation={Math.max(1.2, (1 - (st.hardness ?? 0.4)) * 2.8)} />
                    </filter>
                  </defs>
                )}
                <polyline
                  points={pts.join(' ')}
                  fill="none"
                  stroke={st.color}
                  strokeWidth={sw}
                  strokeOpacity={(st.opacity ?? 1) * (isHi ? 0.35 : isSoft ? 0.72 : 1)}
                  strokeLinecap={isHi ? 'butt' : 'round'}
                  strokeLinejoin="round"
                  strokeDasharray={st.brush === 'dotted' ? `${Math.max(1, sw)} ${Math.max(2, sw * 1.8)}` : undefined}
                  filter={isSoft ? `url(#${blurId})` : undefined}
                />
              </svg>
            );
          };

          return (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="fixed top-15 left-1/2 -translate-x-1/2 z-50 flex flex-col items-center gap-1.5"
            >
              <div
                className="glass-panel rounded-2xl px-2.5 py-1.5 flex items-center gap-2 shadow-xl border"
                style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
              >
                <button
                  type="button"
                  onClick={() => setSelectionListOpen((v) => !v)}
                  className="text-[11px] font-bold px-1.5 py-0.5 rounded-lg flex items-center gap-1 hover:bg-black/5 transition-colors"
                  style={{ color: 'var(--text-main)' }}
                  title="Click to preview & choose which items/strokes to keep or delete"
                >
                  <span>
                    {selItems.length > 0 && selStrokes.length > 0
                      ? `${selItems.length} items & ${selStrokes.length} strokes`
                      : selStrokes.length > 0
                        ? `${selStrokes.length} ${selStrokes.length === 1 ? 'stroke' : 'strokes'} selected`
                        : `${selItems.length} items selected`}
                  </span>
                  <ChevronDown
                    size={12}
                    className={`transition-transform ${selectionListOpen ? 'rotate-180' : ''}`}
                    style={{ color: 'var(--accent)' }}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (selectedIds.length > 0) deleteSelected();
                    if (selectedStrokeIds.length > 0) deleteSelectedStrokes();
                    setSelectionListOpen(false);
                  }}
                  className="px-2.5 py-1 rounded-lg text-[10px] font-bold text-white flex items-center gap-1 hover:opacity-90"
                  style={{ background: 'var(--accent)' }}
                  title="Delete selected (Del / Backspace)"
                >
                  <Trash2 size={11} />
                  <span>Delete</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedIds([]);
                    setSelectedStrokeIds([]);
                    setSelectionListOpen(false);
                  }}
                  className="p-1 rounded-lg hover:opacity-75"
                  style={{ color: 'var(--text-muted)' }}
                  title="Clear selection"
                >
                  <X size={13} />
                </button>
              </div>

              {/* Expandable Selection Preview Popover */}
              {selectionListOpen && (
                <div
                  onWheel={(e) => e.stopPropagation()}
                  className="w-72 max-h-72 rounded-2xl border shadow-2xl p-2 flex flex-col gap-1.5 overflow-y-auto"
                  style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
                >
                  {selItems.length > 0 && (
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center justify-between px-1">
                        <span className="text-[9px] font-bold uppercase tracking-wider opacity-60">
                          Board Items ({selItems.length})
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedIds([])}
                          className="text-[9.5px] font-semibold hover:underline"
                          style={{ color: 'var(--accent)' }}
                        >
                          Keep all items
                        </button>
                      </div>
                      {selItems.map((it) => (
                        <div
                          key={it.id}
                          onMouseEnter={() => setHoveredPreviewItemId(it.id)}
                          onMouseLeave={() => setHoveredPreviewItemId(null)}
                          className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl border transition-colors"
                          style={{
                            background: hoveredPreviewItemId === it.id ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                            borderColor: hoveredPreviewItemId === it.id ? 'var(--accent)' : 'var(--border-subtle)',
                          }}
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            {/* Visual Thumbnail Preview */}
                            <div
                              className="w-8 h-6 rounded-md border overflow-hidden flex items-center justify-center shrink-0"
                              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
                            >
                              {it.type === 'image' && (
                                <img src={it.src} alt="" className="w-full h-full object-cover" />
                              )}
                              {it.type === 'note' && (
                                <span
                                  className="w-full h-full flex items-center justify-center text-[9px] font-bold"
                                  style={{ background: it.bgColor || '#FFF0F5', color: '#3D2530' }}
                                >
                                  Note
                                </span>
                              )}
                              {it.type === 'text' && (
                                <span
                                  className="text-[11px] font-bold"
                                  style={{ color: it.color, fontFamily: it.fontFamily || undefined }}
                                >
                                  Aa
                                </span>
                              )}
                              {it.type === 'palette' && (
                                <div className="w-full h-full flex">
                                  {it.swatches.slice(0, 5).map((sw) => (
                                    <span key={sw.id} className="flex-1 h-full" style={{ background: sw.hex }} />
                                  ))}
                                </div>
                              )}
                              {it.type === 'swatch' && (
                                <span className="w-full h-full" style={{ background: it.hex }} />
                              )}
                              {it.type === 'frame' && (
                                <span
                                  className="w-5 h-3.5 rounded-[2px] border"
                                  style={{ background: it.bgColor === 'transparent' ? 'transparent' : it.bgColor, borderColor: 'var(--accent)' }}
                                />
                              )}
                            </div>

                            <div className="min-w-0 flex-1 leading-tight">
                              <div className="text-[11px] font-semibold truncate" style={{ color: 'var(--text-main)' }}>
                                {it.type === 'image'
                                  ? it.name
                                  : it.type === 'note'
                                    ? it.title || 'Sticky Note'
                                    : it.type === 'text'
                                      ? it.content.trim() || 'Empty Text'
                                      : it.type === 'palette'
                                        ? it.title
                                        : it.type === 'swatch'
                                          ? it.label || it.hex
                                          : it.title}
                              </div>
                              <div className="text-[9px] capitalize opacity-55">{it.type}</div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => setSelectedIds(selectedIds.filter((id) => id !== it.id))}
                              className="px-1.5 py-0.5 rounded-md text-[9.5px] font-semibold border hover:opacity-80"
                              style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                              title="Unselect (keep on board)"
                            >
                              Keep
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteItem(it.id)}
                              className="p-1 rounded-md hover:text-red-500 transition-colors"
                              style={{ color: 'var(--text-muted)' }}
                              title="Delete this item now"
                            >
                              <Trash2 size={11} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {selStrokes.length > 0 && (
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center justify-between px-1 pt-0.5">
                        <span className="text-[9px] font-bold uppercase tracking-wider opacity-60">
                          Strokes ({selStrokes.length})
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedStrokeIds([])}
                          className="text-[9.5px] font-semibold hover:underline"
                          style={{ color: 'var(--accent)' }}
                        >
                          Keep all strokes
                        </button>
                      </div>
                      {selStrokes.map((st, idx) => (
                        <div
                          key={st.id}
                          onMouseEnter={() => setHoveredPreviewStrokeId(st.id)}
                          onMouseLeave={() => setHoveredPreviewStrokeId(null)}
                          className="flex items-center justify-between gap-2 px-2 py-1 rounded-xl border transition-colors"
                          style={{
                            background: hoveredPreviewStrokeId === st.id ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                            borderColor: hoveredPreviewStrokeId === st.id ? 'var(--accent)' : 'var(--border-subtle)',
                          }}
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <div
                              className="w-9 h-6 rounded-md border flex items-center justify-center shrink-0 overflow-hidden"
                              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
                            >
                              {renderStrokeMiniSvg(st)}
                            </div>
                            <div className="min-w-0 flex-1 leading-tight">
                              <div className="text-[10.5px] font-semibold truncate capitalize" style={{ color: 'var(--text-main)' }}>
                                {st.brush} stroke #{idx + 1}
                              </div>
                              <div className="text-[9px] font-mono opacity-55">
                                {Math.round(st.size)}px • {st.color}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedStrokeIds(selectedStrokeIds.filter((id) => id !== st.id))
                              }
                              className="px-1.5 py-0.5 rounded-md text-[9.5px] font-semibold border hover:opacity-80"
                              style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                              title="Unselect (keep stroke)"
                            >
                              Keep
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteStroke(st.id)}
                              className="p-1 rounded-md hover:text-red-500 transition-colors"
                              style={{ color: 'var(--text-muted)' }}
                              title="Delete this stroke now"
                            >
                              <Trash2 size={11} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })()}

      {/* Floating On-Canvas Cutout Lasso Bar (New / + Add / - Sub + Undo + Extract Sticker) */}
      {cutoutDraft && (cutoutDraft.region.length > 0 || (cutoutMode === 'polygon' && cutoutDraft.points.length >= 3)) && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="fixed top-15 left-1/2 -translate-x-1/2 z-50 glass-panel rounded-2xl px-2 py-1.5 flex items-center gap-1 shadow-xl border"
          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          {(
            [
              { id: 'replace', label: 'New', icon: <SquareDashed size={12} /> },
              { id: 'add', label: 'Add', icon: <Plus size={12} /> },
              { id: 'subtract', label: 'Sub', icon: <Minus size={12} /> },
            ] as const
          ).map((m) => {
            const active = cutoutOp === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setCutoutOp(m.id)}
                className="px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition-all"
                style={{
                  background: active ? (m.id === 'subtract' ? '#EF4444' : 'var(--accent)') : 'transparent',
                  color: active ? '#FFFFFF' : 'var(--text-muted)',
                }}
                title={
                  m.id === 'add'
                    ? 'Add to cutout (or hold Shift while drawing)'
                    : m.id === 'subtract'
                      ? 'Subtract from cutout (or hold Alt while drawing)'
                      : 'Start a fresh cutout'
                }
              >
                {m.icon}
                <span>{m.label}</span>
              </button>
            );
          })}

          <div className="w-px h-4 mx-0.5" style={{ background: 'var(--border-subtle)' }} />

          <label
            className="flex items-center gap-1.5 px-1.5 text-[10px] font-semibold select-none"
            style={{ color: 'var(--text-muted)' }}
            title="Live edge smoothness — drag to smooth out hand wobble before extracting"
          >
            <span>Smooth</span>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={cutoutSmoothness}
              onChange={(e) => setCutoutSmoothness(Number(e.target.value))}
              className="w-16 accent-[var(--accent)] h-1.5 cursor-pointer"
            />
            <span className="font-mono w-7 text-right">{cutoutSmoothness}%</span>
          </label>

          <div className="w-px h-4 mx-0.5" style={{ background: 'var(--border-subtle)' }} />

          {cutoutDraft.history.length > 0 && (
            <button
              type="button"
              onClick={() => {
                const cur = cutoutDraftRef.current;
                if (!cur || cur.history.length === 0) return;
                const prevRegion = cur.history[cur.history.length - 1];
                const next = {
                  ...cur,
                  region: prevRegion,
                  history: cur.history.slice(0, -1),
                  points: [],
                  closed: prevRegion.length > 0,
                };
                cutoutDraftRef.current = next;
                setCutoutDraft(next);
              }}
              className="px-2 py-1 rounded-lg text-[10px] font-semibold border hover:opacity-85"
              style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
              title="Undo last Add/Subtract loop (Ctrl+Z)"
            >
              ↺ Undo
            </button>
          )}

          <button
            type="button"
            onClick={() => void commitOnCanvasCutout(Boolean(cutoutDraft.editingBackup))}
            className="px-2.5 py-1 rounded-lg text-[10px] font-bold text-white hover:opacity-90"
            style={{ background: 'var(--accent)' }}
          >
            {cutoutDraft.editingBackup ? 'Update Sticker ✦' : 'Extract Sticker ✦'}
          </button>
          {!cutoutDraft.editingBackup && (
            <button
              type="button"
              onClick={() => void commitOnCanvasCutout(true)}
              className="px-2 py-1 rounded-lg text-[10px] font-semibold border hover:opacity-85"
              style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
            >
              Replace
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setCutoutOp('replace');
              cancelCutoutDraft();
            }}
            className="p-1 rounded-lg hover:opacity-75"
            style={{ color: 'var(--text-muted)' }}
            title={cutoutDraft.editingBackup ? 'Cancel (Esc)' : 'Clear cutout (Esc)'}
          >
            <X size={13} />
          </button>
        </div>
      )}

      {/* Floating CSP Free Transform Action Bar */}
      {transformSession && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="fixed top-15 left-1/2 -translate-x-1/2 z-50 glass-panel rounded-2xl px-2.5 py-1.5 flex items-center gap-1.5 shadow-xl border"
          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <span className="text-[11px] font-bold px-1" style={{ color: 'var(--accent)' }}>
            Transform
          </span>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('sparkie-transform', { detail: 'flipX' }))}
            className="px-2 py-1 rounded-lg text-[10px] font-semibold border hover:opacity-85"
            style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
          >
            ⇄ Flip H
          </button>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('sparkie-transform', { detail: 'flipY' }))}
            className="px-2 py-1 rounded-lg text-[10px] font-semibold border hover:opacity-85"
            style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
          >
            ⇅ Flip V
          </button>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('sparkie-transform', { detail: 'reset' }))}
            className="px-2 py-1 rounded-lg text-[10px] font-semibold border hover:opacity-85"
            style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
          >
            ↺ Reset
          </button>
          <button
            type="button"
            onClick={cancelTransformSession}
            className="px-2.5 py-1 rounded-lg text-[10px] font-semibold border hover:opacity-85"
            style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={commitTransformSession}
            className="px-2.5 py-1 rounded-lg text-[10px] font-bold text-white hover:opacity-90"
            style={{ background: 'var(--accent)' }}
          >
            Apply ↵
          </button>
        </div>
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
              { id: 'denseSketch', label: 'Dense Sketch' },
              { id: 'soft', label: 'Soft' },
              { id: 'oil', label: 'Impasto Oil' },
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

      {/* CSP-style Configurable Exact-Size Brush Cursor (Circle / Dot / Crosshair / Tool Icon) */}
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
          {(brushCursorStyle === 'circleDot' || brushCursorStyle === 'toolIcon') && (
            <span
              className="w-1 h-1 rounded-full"
              style={{ background: tool === 'eraser' ? '#1C1C1E' : brushColor }}
            />
          )}
          {brushCursorStyle === 'circleCross' && (
            <svg width="10" height="10" viewBox="0 0 10 10" className="overflow-visible">
              <path d="M5 1v8M1 5h8" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
              <path d="M5 1v8M1 5h8" stroke="#1C1C1E" strokeWidth="1.2" strokeLinecap="round" />
            </svg>
          )}
          {brushCursorStyle === 'toolIcon' && (
            <span
              className="absolute -bottom-3 -right-3 px-1 py-0.5 rounded-md text-[9px] font-bold shadow border"
              style={{
                background: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--accent)',
              }}
            >
              {tool === 'eraser' ? '⌫' : tool === 'liquify' ? '〰' : tool === 'dotted' ? '✦' : '✎'}
            </span>
          )}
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
