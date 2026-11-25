import { create } from 'zustand';
import { loadBoard, saveBoard } from '../db/storage';
import { combineSelection } from '../utils/selection';
import type {
  CanvasItem,
  EraserMode,
  ImageItem,
  LassoMode,
  Layer,
  NoteItem,
  PaletteItem,
  PixelStampData,
  SelectionRegion,
  StrokeItem,
  SwatchItem,
  TextItem,
  ThemeName,
  ToolType,
  Viewport,
  WorkspaceTab,
} from '../types/canvas';

export type EyedropperTarget =
  | { type: 'palette'; itemId: string; triggeredByAlt?: boolean }
  | { type: 'brush'; triggeredByAlt?: boolean };

interface HistorySnapshot {
  items: CanvasItem[];
  strokes: StrokeItem[];
}

const MAX_HISTORY = 50;

interface CanvasState {
  boardName: string;
  activeTab: WorkspaceTab;
  layersPanelOpen: boolean;
  items: CanvasItem[];
  strokes: StrokeItem[];
  layers: Layer[];
  activeLayerId: string;
  past: HistorySnapshot[];
  future: HistorySnapshot[];
  selectedIds: string[];
  tool: ToolType;
  brushColor: string;
  brushSize: number;
  brushOpacity: number;
  brushHardness: number;
  presetColors: string[];
  primaryColor: string;
  secondaryColor: string;
  activeColorSlot: 'primary' | 'secondary';
  isTransparentColor: boolean;
  eraserMode: EraserMode;
  lassoMode: LassoMode;
  selectionRegion: SelectionRegion;
  stabilization: number;
  showDotGrid: boolean;
  showBrushCursor: boolean;
  allowPenToType: boolean;
  autoSaveMode: 'instant' | '30min';
  theme: ThemeName;
  viewport: Viewport;
  grayscaleMode: boolean;
  alwaysOnTop: boolean;
  dockTargetPaletteId: string | null;
  eyedropperTarget: EyedropperTarget | null;
  eyedropperPreviewHex: string | null;
  isLoaded: boolean;
  toast: string | null;

  // Actions
  hydrate: () => Promise<void>;
  pushHistory: () => void;
  undo: () => void;
  redo: () => void;
  setTool: (tool: ToolType) => void;
  startEyedropper: (target: EyedropperTarget) => void;
  setEyedropperPreviewHex: (hex: string | null) => void;
  stopEyedropper: () => void;
  setBrushColor: (color: string) => void;
  setBrushSize: (size: number) => void;
  setBrushOpacity: (opacity: number) => void;
  setBrushHardness: (hardness: number) => void;
  setPresetColor: (index: number, hex: string) => void;
  selectColorSlot: (slot: 'primary' | 'secondary') => void;
  swapColorSlots: () => void;
  toggleTransparentColor: () => void;
  setEraserMode: (mode: EraserMode) => void;
  setLassoMode: (mode: LassoMode) => void;
  applyLassoPolygon: (points: [number, number][], modeOverride?: LassoMode) => void;
  setSelectionRegion: (region: SelectionRegion) => void;
  commitSelectionPixelMove: (
    cutRegion: SelectionRegion,
    nextRegion: SelectionRegion,
    stamp: PixelStampData
  ) => void;
  clearSelection: () => void;
  fillSelection: () => void;
  eraseSelection: () => void;
  setStabilization: (value: number) => void;
  toggleDotGrid: () => void;
  toggleBrushCursor: () => void;
  toggleAllowPenToType: () => void;
  setAutoSaveMode: (mode: 'instant' | '30min') => void;
  saveNow: (silent?: boolean) => Promise<void>;
  setTheme: (theme: ThemeName) => void;
  setViewport: (viewport: Viewport) => void;
  selectItem: (id: string | null) => void;
  toggleSelectItem: (id: string) => void;
  setSelectedIds: (ids: string[]) => void;
  selectAll: () => void;
  toggleGrayscale: () => void;
  setAlwaysOnTop: (value: boolean) => void;
  showToast: (msg: string) => void;

  // Item CRUD
  addImage: (src: string, name: string, x: number, y: number, width: number, height: number) => void;
  addNote: (x: number, y: number) => void;
  addText: (x: number, y: number) => void;
  addPalette: (x: number, y: number) => void;
  addSwatchCard: (hex: string, label: string, x: number, y: number) => void;
  setDockTargetPaletteId: (id: string | null) => void;
  dockSwatchIntoPalette: (swatchId: string, paletteId: string) => void;
  updateItem: (id: string, patch: Partial<CanvasItem>) => void;
  moveItems: (positions: Record<string, { x: number; y: number }>) => void;
  deleteItem: (id: string) => void;
  deleteSelected: () => void;
  bringToFront: (id: string) => void;

  // Strokes
  setActiveTab: (tab: WorkspaceTab) => void;
  toggleLayersPanel: () => void;
  addLayer: () => void;
  deleteLayer: (id: string) => void;
  setActiveLayer: (id: string) => void;
  toggleLayerVisibility: (id: string) => void;
  setLayerOpacity: (id: string, opacity: number) => void;
  renameLayer: (id: string, name: string) => void;
  moveLayer: (id: string, dir: 'up' | 'down') => void;
  reorderStackEntry: (
    kind: 'layer' | 'item',
    id: string,
    action: 'up' | 'down' | 'top' | 'bottom'
  ) => void;
  toggleItemVisibility: (id: string) => void;
  addStroke: (stroke: StrokeItem) => void;
  deleteStroke: (id: string) => void;
  clearStrokes: () => void;
  clearBoard: () => void;
  resetViewport: () => void;
}

const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

const STARTER_ITEMS: CanvasItem[] = [
  {
    id: 'starter-palette',
    type: 'palette',
    x: 110,
    y: 120,
    width: 244,
    height: 276,
    zIndex: 1,
    title: 'Strawberry Milk Palette',
    swatches: [
      { id: 'sw-1', hex: '#FFD6E5', label: 'Baby Pink' },
      { id: 'sw-2', hex: '#E57399', label: 'Rose Berry' },
      { id: 'sw-3', hex: '#FFF5F8', label: 'Cream Milk' },
      { id: 'sw-4', hex: '#7D4E65', label: 'Plum Shadow' },
    ],
  },
  {
    id: 'starter-note',
    type: 'note',
    x: 410,
    y: 135,
    width: 260,
    height: 195,
    zIndex: 2,
    title: 'Welcome to Sparkie ✦',
    content:
      'Made by an artist; for artists.\n\n• Drag & drop or Ctrl+V images anywhere\n• Click any hex swatch to copy\n• Hold Space + drag to pan, scroll to zoom\n• Switch brushes below to sketch!',
    bgColor: '#FFE8F0',
  },
];

let saveTimer: ReturnType<typeof setTimeout> | null = null;
let toastTimer: ReturnType<typeof setTimeout> | null = null;

const DEFAULT_LAYERS: Layer[] = [
  { id: 'layer-1', name: 'Sketch Layer 1', visible: true, opacity: 1, zIndex: 10 },
];

function persistNow(state: CanvasState): Promise<void> {
  if (!state.isLoaded) return Promise.resolve();
  return saveBoard({
    name: state.boardName,
    items: state.items,
    strokes: state.strokes,
    layers: state.layers,
    viewport: state.viewport,
    theme: state.theme,
    stabilization: state.stabilization,
    showDotGrid: state.showDotGrid,
    showBrushCursor: state.showBrushCursor,
    allowPenToType: state.allowPenToType,
    autoSaveMode: state.autoSaveMode,
  });
}

function scheduleSave(get: () => CanvasState) {
  // When in 30-min Auto-Save mode, never block sketching with background saves!
  if (get().autoSaveMode === '30min') return;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    void persistNow(get());
  }, 1800);
}

export const useCanvasStore = create<CanvasState>((set, get) => ({
  boardName: 'My Studio Board',
  activeTab: 'canvas',
  layersPanelOpen: false,
  items: STARTER_ITEMS,
  strokes: [],
  layers: DEFAULT_LAYERS,
  activeLayerId: 'layer-1',
  past: [],
  future: [],
  selectedIds: [],
  tool: 'select',
  brushColor: '#3D2530',
  brushSize: 5,
  brushOpacity: 1,
  brushHardness: 0.4,
  presetColors: ['#3D2530', '#E57399', '#2A9D8F', '#F4A261'],
  primaryColor: '#3D2530',
  secondaryColor: '#E57399',
  activeColorSlot: 'primary',
  isTransparentColor: false,
  eraserMode: 'precise',
  lassoMode: 'replace',
  selectionRegion: [],
  stabilization: 25,
  showDotGrid: true,
  showBrushCursor: true,
  allowPenToType: false,
  autoSaveMode: '30min',
  theme: 'babypink',
  viewport: { x: 0, y: 0, zoom: 1 },
  grayscaleMode: false,
  alwaysOnTop: false,
  dockTargetPaletteId: null,
  eyedropperTarget: null,
  eyedropperPreviewHex: null,
  isLoaded: false,
  toast: null,

  hydrate: async () => {
    try {
      const saved = await loadBoard();
      if (saved) {
        const loadedLayers =
          saved.layers && saved.layers.length > 0
            ? saved.layers.map((l, idx) => ({
                ...l,
                zIndex: l.zIndex ?? 10 + idx,
              }))
            : DEFAULT_LAYERS;
        set({
          boardName: saved.name,
          items: saved.items,
          strokes: saved.strokes,
          layers: loadedLayers,
          activeLayerId: loadedLayers[loadedLayers.length - 1].id,
          past: [],
          future: [],
          viewport: saved.viewport,
          theme: saved.theme,
          stabilization: saved.stabilization ?? 25,
          showDotGrid: saved.showDotGrid ?? true,
          showBrushCursor: saved.showBrushCursor ?? true,
          allowPenToType: saved.allowPenToType ?? false,
          autoSaveMode: saved.autoSaveMode ?? '30min',
          isLoaded: true,
        });
      } else {
        set({ isLoaded: true });
        scheduleSave(get);
      }
    } catch {
      set({ isLoaded: true });
    }
  },

  pushHistory: () => {
    set((s) => ({
      past: [...s.past.slice(-(MAX_HISTORY - 1)), { items: s.items, strokes: s.strokes }],
      future: [],
    }));
  },

  undo: () => {
    const { past, items, strokes } = get();
    if (past.length === 0) return;
    const previous = past[past.length - 1];
    set({
      items: previous.items,
      strokes: previous.strokes,
      past: past.slice(0, -1),
      future: [{ items, strokes }, ...get().future].slice(0, MAX_HISTORY),
      selectedIds: [],
    });
    scheduleSave(get);
  },

  redo: () => {
    const { future, items, strokes } = get();
    if (future.length === 0) return;
    const next = future[0];
    set({
      items: next.items,
      strokes: next.strokes,
      past: [...get().past, { items, strokes }].slice(-MAX_HISTORY),
      future: future.slice(1),
      selectedIds: [],
    });
    scheduleSave(get);
  },

  setTool: (tool) => set({ tool }),
  startEyedropper: (eyedropperTarget) => set({ eyedropperTarget, eyedropperPreviewHex: null }),
  setEyedropperPreviewHex: (eyedropperPreviewHex) => set({ eyedropperPreviewHex }),
  stopEyedropper: () => set({ eyedropperTarget: null, eyedropperPreviewHex: null }),
  setBrushColor: (brushColor) =>
    set((s) => ({
      brushColor,
      isTransparentColor: false,
      primaryColor: s.activeColorSlot === 'primary' ? brushColor : s.primaryColor,
      secondaryColor: s.activeColorSlot === 'secondary' ? brushColor : s.secondaryColor,
    })),

  setBrushSize: (brushSize) => set({ brushSize }),

  setBrushOpacity: (brushOpacity) =>
    set({ brushOpacity: Math.min(1, Math.max(0.1, brushOpacity)) }),

  setBrushHardness: (brushHardness) =>
    set({ brushHardness: Math.min(1, Math.max(0, brushHardness)) }),

  setPresetColor: (index, hex) =>
    set((s) => {
      const next = [...s.presetColors];
      next[index] = hex.toUpperCase();
      return { presetColors: next };
    }),

  selectColorSlot: (slot) =>
    set((s) => ({
      activeColorSlot: slot,
      isTransparentColor: false,
      brushColor: slot === 'primary' ? s.primaryColor : s.secondaryColor,
    })),

  swapColorSlots: () =>
    set((s) => {
      const nextSlot = s.activeColorSlot === 'primary' ? 'secondary' : 'primary';
      return {
        activeColorSlot: nextSlot,
        isTransparentColor: false,
        brushColor: nextSlot === 'primary' ? s.primaryColor : s.secondaryColor,
      };
    }),

  toggleTransparentColor: () => {
    const s = get();
    const next = !s.isTransparentColor;
    set({ isTransparentColor: next });
    s.showToast(next ? 'Transparent Color ON (Pen acts as Eraser)' : `Back to ${s.brushColor}`);
  },

  setEraserMode: (eraserMode) => set({ eraserMode }),

  setLassoMode: (lassoMode) => set({ lassoMode }),

  applyLassoPolygon: (points, modeOverride) => {
    if (points.length < 3) return;
    const mode = modeOverride ?? get().lassoMode;
    set((s) => ({
      selectionRegion: combineSelection(s.selectionRegion, points, mode),
    }));
  },

  clearSelection: () => set({ selectionRegion: [] }),

  setSelectionRegion: (selectionRegion) => set({ selectionRegion }),

  commitSelectionPixelMove: (cutRegion, nextRegion, stamp) => {
    const s = get();
    s.pushHistory();
    const cutStroke: StrokeItem = {
      id: `cut-${uid()}`,
      layerId: s.activeLayerId,
      brush: 'lassoFill',
      color: '#000000',
      size: 1,
      opacity: 1,
      points: [],
      region: cutRegion,
      isEraser: true,
    };
    const stampStroke: StrokeItem = {
      id: `stamp-${uid()}`,
      layerId: s.activeLayerId,
      brush: 'pixelStamp',
      color: '#000000',
      size: 1,
      opacity: 1,
      points: [],
      stamp,
    };
    set((curr) => ({
      selectionRegion: nextRegion,
      strokes: [...curr.strokes, cutStroke, stampStroke],
    }));
    scheduleSave(get);
  },

  fillSelection: () => {
    const s = get();
    if (s.selectionRegion.length === 0) return;
    s.pushHistory();
    const fillStroke: StrokeItem = {
      id: `fill-${uid()}`,
      layerId: s.activeLayerId,
      brush: 'lassoFill',
      color: s.brushColor,
      size: 1,
      opacity: s.brushOpacity,
      points: [],
      region: s.selectionRegion,
      isEraser: false,
    };
    set((curr) => ({ strokes: [...curr.strokes, fillStroke] }));
    scheduleSave(get);
    s.showToast('Filled selection');
  },

  eraseSelection: () => {
    const s = get();
    if (s.selectionRegion.length === 0) return;
    s.pushHistory();
    const eraseStroke: StrokeItem = {
      id: `erase-sel-${uid()}`,
      layerId: s.activeLayerId,
      brush: 'lassoFill',
      color: '#000000',
      size: 1,
      opacity: 1,
      points: [],
      region: s.selectionRegion,
      isEraser: true,
    };
    set((curr) => ({ strokes: [...curr.strokes, eraseStroke] }));
    scheduleSave(get);
    s.showToast('Cleared selection pixels');
  },

  setStabilization: (stabilization) => {
    set({ stabilization: Math.min(100, Math.max(0, stabilization)) });
    scheduleSave(get);
  },

  toggleDotGrid: () => {
    set((s) => ({ showDotGrid: !s.showDotGrid }));
    scheduleSave(get);
  },

  toggleBrushCursor: () => {
    set((s) => ({ showBrushCursor: !s.showBrushCursor }));
    scheduleSave(get);
  },

  toggleAllowPenToType: () => {
    set((s) => ({ allowPenToType: !s.allowPenToType }));
    void persistNow(get());
  },

  setAutoSaveMode: (autoSaveMode) => {
    set({ autoSaveMode });
    void persistNow(get());
    get().showToast(
      autoSaveMode === '30min' ? 'Auto-Save set to every 30 mins (Ctrl+S anytime)' : 'Auto-Save set to Instant'
    );
  },

  saveNow: async (silent = false) => {
    await persistNow(get());
    if (!silent) get().showToast('Saved studio board ✦');
  },

  setTheme: (theme) => {
    set({ theme });
    scheduleSave(get);
  },

  setViewport: (viewport) => {
    set({ viewport });
    scheduleSave(get);
  },

  resetViewport: () => {
    set({ viewport: { x: 0, y: 0, zoom: 1 } });
    scheduleSave(get);
  },

  selectItem: (id) => set({ selectedIds: id ? [id] : [] }),

  toggleSelectItem: (id) =>
    set((s) => ({
      selectedIds: s.selectedIds.includes(id)
        ? s.selectedIds.filter((sid) => sid !== id)
        : [...s.selectedIds, id],
    })),

  setSelectedIds: (selectedIds) => set({ selectedIds }),

  selectAll: () => set((s) => ({ selectedIds: s.items.map((item) => item.id) })),

  toggleGrayscale: () => {
    const next = !get().grayscaleMode;
    set({ grayscaleMode: next });
    get().showToast(next ? 'Value Check ON (Grayscale)' : 'Value Check OFF (Color)');
  },

  setAlwaysOnTop: (alwaysOnTop) => set({ alwaysOnTop }),

  showToast: (msg) => {
    set({ toast: msg });
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => set({ toast: null }), 2200);
  },

  addImage: (src, name, x, y, width, height) => {
    get().pushHistory();
    const maxZ = get().items.reduce((acc, item) => Math.max(acc, item.zIndex), 0);
    const newItem: ImageItem = {
      id: uid(),
      type: 'image',
      src,
      name,
      x,
      y,
      width,
      height,
      zIndex: maxZ + 1,
      flippedX: false,
      opacity: 1,
      showDetails: false,
    };
    set((s) => ({ items: [...s.items, newItem], selectedIds: [newItem.id], tool: 'select' }));
    scheduleSave(get);
  },

  addNote: (x, y) => {
    get().pushHistory();
    const maxZ = get().items.reduce((acc, item) => Math.max(acc, item.zIndex), 0);
    const noteColors = ['#FFE8F0', '#FFF6CC', '#E6F5EC', '#ECE6FA'];
    const bgColor = noteColors[get().items.length % noteColors.length];
    const newItem: NoteItem = {
      id: uid(),
      type: 'note',
      x,
      y,
      width: 240,
      height: 170,
      zIndex: maxZ + 1,
      title: 'Studio Note',
      content: '',
      bgColor,
    };
    set((s) => ({ items: [...s.items, newItem], selectedIds: [newItem.id], tool: 'select' }));
    scheduleSave(get);
  },

  addText: (x, y) => {
    get().pushHistory();
    const maxZ = get().items.reduce((acc, item) => Math.max(acc, item.zIndex), 0);
    const newItem: TextItem = {
      id: uid(),
      type: 'text',
      x,
      y,
      width: 220,
      height: 54,
      zIndex: maxZ + 1,
      content: '',
      fontSize: 20,
      color: get().theme === 'midnight' ? '#F3F3F6' : '#3D2530',
      bold: false,
    };
    set((s) => ({ items: [...s.items, newItem], selectedIds: [newItem.id], tool: 'select' }));
    scheduleSave(get);
  },

  addPalette: (x, y) => {
    get().pushHistory();
    const maxZ = get().items.reduce((acc, item) => Math.max(acc, item.zIndex), 0);
    const newItem: PaletteItem = {
      id: uid(),
      type: 'palette',
      x,
      y,
      width: 244,
      height: 260,
      zIndex: maxZ + 1,
      title: 'New Palette',
      swatches: [
        { id: uid(), hex: '#F9B4C9', label: 'Blush' },
        { id: uid(), hex: '#F4A261', label: 'Peach' },
        { id: uid(), hex: '#6D9DC5', label: 'Sky' },
      ],
    };
    set((s) => ({ items: [...s.items, newItem], selectedIds: [newItem.id], tool: 'select' }));
    scheduleSave(get);
  },

  addSwatchCard: (hex, label, x, y) => {
    get().pushHistory();
    const maxZ = get().items.reduce((acc, item) => Math.max(acc, item.zIndex), 0);
    const newItem: SwatchItem = {
      id: uid(),
      type: 'swatch',
      x,
      y,
      width: 126,
      height: 164,
      zIndex: maxZ + 1,
      hex: hex.toUpperCase(),
      label: label || hex.toUpperCase(),
    };
    set((s) => ({ items: [...s.items, newItem], selectedIds: [newItem.id], tool: 'select' }));
    scheduleSave(get);
  },

  setDockTargetPaletteId: (dockTargetPaletteId) => set({ dockTargetPaletteId }),

  dockSwatchIntoPalette: (swatchId, paletteId) => {
    const state = get();
    const swatch = state.items.find(
      (it): it is SwatchItem => it.id === swatchId && it.type === 'swatch'
    );
    const palette = state.items.find(
      (it): it is PaletteItem => it.id === paletteId && it.type === 'palette'
    );
    if (!swatch || !palette) return;

    state.pushHistory();
    const nextSwatches = [
      ...palette.swatches,
      { id: uid(), hex: swatch.hex, label: swatch.label || 'Color' },
    ];
    const nextHeight = Math.max(palette.height, 114 + nextSwatches.length * 46);

    set((s) => ({
      items: s.items
        .filter((it) => it.id !== swatchId)
        .map((it) =>
          it.id === paletteId
            ? ({ ...it, swatches: nextSwatches, height: nextHeight } as PaletteItem)
            : it
        ),
      selectedIds: [paletteId],
      dockTargetPaletteId: null,
    }));
    scheduleSave(get);
    get().showToast(`Docked ${swatch.label || swatch.hex} into ${palette.title}`);
  },

  updateItem: (id, patch) => {
    set((s) => ({
      items: s.items.map((item) => (item.id === id ? ({ ...item, ...patch } as CanvasItem) : item)),
    }));
    scheduleSave(get);
  },

  moveItems: (positions) => {
    set((s) => ({
      items: s.items.map((item) =>
        positions[item.id] ? { ...item, x: positions[item.id].x, y: positions[item.id].y } : item
      ),
    }));
    scheduleSave(get);
  },

  deleteItem: (id) => {
    get().pushHistory();
    set((s) => ({
      items: s.items.filter((item) => item.id !== id),
      selectedIds: s.selectedIds.filter((sid) => sid !== id),
    }));
    scheduleSave(get);
  },

  deleteSelected: () => {
    const ids = get().selectedIds;
    if (ids.length === 0) return;
    get().pushHistory();
    set((s) => ({
      items: s.items.filter((item) => !ids.includes(item.id)),
      selectedIds: [],
    }));
    scheduleSave(get);
  },

  bringToFront: (id) => {
    const maxZ = get().items.reduce((acc, item) => Math.max(acc, item.zIndex), 0);
    set((s) => ({
      items: s.items.map((item) => (item.id === id ? { ...item, zIndex: maxZ + 1 } : item)),
    }));
  },

  setActiveTab: (activeTab) => set({ activeTab }),
  toggleLayersPanel: () => set((s) => ({ layersPanelOpen: !s.layersPanelOpen })),

  addLayer: () => {
    const state = get();
    const maxZ = Math.max(
      0,
      ...state.items.map((i) => i.zIndex),
      ...state.layers.map((l) => l.zIndex)
    );
    const count = state.layers.length + 1;
    const newLayer: Layer = {
      id: `layer-${uid()}`,
      name: `Sketch Layer ${count}`,
      visible: true,
      opacity: 1,
      zIndex: maxZ + 1,
    };
    set((s) => ({ layers: [...s.layers, newLayer], activeLayerId: newLayer.id }));
    scheduleSave(get);
  },

  deleteLayer: (id) => {
    const layers = get().layers;
    if (layers.length <= 1) return;
    get().pushHistory();
    const nextLayers = layers.filter((l) => l.id !== id);
    set((s) => ({
      layers: nextLayers,
      activeLayerId: s.activeLayerId === id ? nextLayers[nextLayers.length - 1].id : s.activeLayerId,
      strokes: s.strokes.filter((st) => (st.layerId ?? 'layer-1') !== id),
    }));
    scheduleSave(get);
  },

  setActiveLayer: (activeLayerId) => set({ activeLayerId }),

  toggleLayerVisibility: (id) => {
    set((s) => ({
      layers: s.layers.map((l) => (l.id === id ? { ...l, visible: !l.visible } : l)),
    }));
    scheduleSave(get);
  },

  setLayerOpacity: (id, opacity) => {
    set((s) => ({
      layers: s.layers.map((l) =>
        l.id === id ? { ...l, opacity: Math.min(1, Math.max(0, opacity)) } : l
      ),
    }));
    scheduleSave(get);
  },

  renameLayer: (id, name) => {
    set((s) => ({
      layers: s.layers.map((l) => (l.id === id ? { ...l, name } : l)),
    }));
    scheduleSave(get);
  },

  moveLayer: (id, dir) => {
    get().reorderStackEntry('layer', id, dir);
  },

  reorderStackEntry: (kind, id, action) => {
    const state = get();
    // Build unified stack sorted from bottom (lowest zIndex) to top (highest zIndex)
    const entries: { kind: 'layer' | 'item'; id: string; z: number }[] = [
      ...state.layers.map((l) => ({ kind: 'layer' as const, id: l.id, z: l.zIndex })),
      ...state.items.map((i) => ({ kind: 'item' as const, id: i.id, z: i.zIndex })),
    ].sort((a, b) => a.z - b.z);

    const idx = entries.findIndex((e) => e.kind === kind && e.id === id);
    if (idx === -1) return;

    const [entry] = entries.splice(idx, 1);
    if (action === 'top') {
      entries.push(entry);
    } else if (action === 'bottom') {
      entries.unshift(entry);
    } else if (action === 'up') {
      const nextIdx = Math.min(entries.length, idx + 1);
      entries.splice(nextIdx, 0, entry);
    } else {
      const nextIdx = Math.max(0, idx - 1);
      entries.splice(nextIdx, 0, entry);
    }

    const zMap = new Map<string, number>();
    entries.forEach((e, i) => zMap.set(`${e.kind}:${e.id}`, i + 1));

    set((s) => ({
      layers: s.layers.map((l) => ({ ...l, zIndex: zMap.get(`layer:${l.id}`) ?? l.zIndex })),
      items: s.items.map((it) => ({ ...it, zIndex: zMap.get(`item:${it.id}`) ?? it.zIndex })),
    }));
    scheduleSave(get);
  },

  toggleItemVisibility: (id) => {
    set((s) => ({
      items: s.items.map((it) =>
        it.id === id ? ({ ...it, visible: it.visible === false ? true : false } as CanvasItem) : it
      ),
    }));
    scheduleSave(get);
  },

  addStroke: (stroke) => {
    get().pushHistory();
    set((s) => ({ strokes: [...s.strokes, stroke] }));
    scheduleSave(get);
  },

  deleteStroke: (id) => {
    get().pushHistory();
    set((s) => ({ strokes: s.strokes.filter((st) => st.id !== id) }));
    scheduleSave(get);
  },

  clearStrokes: () => {
    if (get().strokes.length === 0) return;
    get().pushHistory();
    set({ strokes: [] });
    scheduleSave(get);
  },

  clearBoard: () => {
    get().pushHistory();
    set({
      items: [],
      strokes: [],
      layers: DEFAULT_LAYERS,
      activeLayerId: 'layer-1',
      selectedIds: [],
      viewport: { x: 0, y: 0, zoom: 1 },
    });
    scheduleSave(get);
    get().showToast('Cleared board (Ctrl+Z to undo!)');
  },
}));
