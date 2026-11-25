import { create } from 'zustand';
import { loadBoard, saveBoard } from '../db/storage';
import type {
  CanvasItem,
  EraserMode,
  ImageItem,
  NoteItem,
  PaletteItem,
  StrokeItem,
  SwatchItem,
  TextItem,
  ThemeName,
  ToolType,
  Viewport,
} from '../types/canvas';

export type EyedropperTarget = { type: 'palette'; itemId: string } | { type: 'brush' };

interface HistorySnapshot {
  items: CanvasItem[];
  strokes: StrokeItem[];
}

const MAX_HISTORY = 50;

interface CanvasState {
  boardName: string;
  items: CanvasItem[];
  strokes: StrokeItem[];
  past: HistorySnapshot[];
  future: HistorySnapshot[];
  selectedIds: string[];
  tool: ToolType;
  brushColor: string;
  brushSize: number;
  brushOpacity: number;
  presetColors: string[];
  primaryColor: string;
  secondaryColor: string;
  activeColorSlot: 'primary' | 'secondary';
  isTransparentColor: boolean;
  eraserMode: EraserMode;
  stabilization: number;
  showDotGrid: boolean;
  showBrushCursor: boolean;
  allowPenToType: boolean;
  theme: ThemeName;
  viewport: Viewport;
  grayscaleMode: boolean;
  alwaysOnTop: boolean;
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
  setPresetColor: (index: number, hex: string) => void;
  selectColorSlot: (slot: 'primary' | 'secondary') => void;
  swapColorSlots: () => void;
  toggleTransparentColor: () => void;
  setEraserMode: (mode: EraserMode) => void;
  setStabilization: (value: number) => void;
  toggleDotGrid: () => void;
  toggleBrushCursor: () => void;
  toggleAllowPenToType: () => void;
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
  updateItem: (id: string, patch: Partial<CanvasItem>) => void;
  moveItems: (positions: Record<string, { x: number; y: number }>) => void;
  deleteItem: (id: string) => void;
  deleteSelected: () => void;
  bringToFront: (id: string) => void;

  // Strokes
  addStroke: (stroke: StrokeItem) => void;
  deleteStroke: (id: string) => void;
  clearStrokes: () => void;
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

function scheduleSave(get: () => CanvasState) {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const state = get();
    if (!state.isLoaded) return;
    void saveBoard({
      name: state.boardName,
      items: state.items,
      strokes: state.strokes,
      viewport: state.viewport,
      theme: state.theme,
      stabilization: state.stabilization,
      showDotGrid: state.showDotGrid,
      showBrushCursor: state.showBrushCursor,
      allowPenToType: state.allowPenToType,
    });
  }, 350);
}

export const useCanvasStore = create<CanvasState>((set, get) => ({
  boardName: 'My Studio Board',
  items: STARTER_ITEMS,
  strokes: [],
  past: [],
  future: [],
  selectedIds: [],
  tool: 'select',
  brushColor: '#3D2530',
  brushSize: 5,
  brushOpacity: 1,
  presetColors: ['#3D2530', '#E57399', '#2A9D8F', '#F4A261'],
  primaryColor: '#3D2530',
  secondaryColor: '#E57399',
  activeColorSlot: 'primary',
  isTransparentColor: false,
  eraserMode: 'precise',
  stabilization: 25,
  showDotGrid: true,
  showBrushCursor: true,
  allowPenToType: false,
  theme: 'babypink',
  viewport: { x: 0, y: 0, zoom: 1 },
  grayscaleMode: false,
  alwaysOnTop: false,
  eyedropperTarget: null,
  eyedropperPreviewHex: null,
  isLoaded: false,
  toast: null,

  hydrate: async () => {
    try {
      const saved = await loadBoard();
      if (saved) {
        set({
          boardName: saved.name,
          items: saved.items,
          strokes: saved.strokes,
          past: [],
          future: [],
          viewport: saved.viewport,
          theme: saved.theme,
          stabilization: saved.stabilization ?? 25,
          showDotGrid: saved.showDotGrid ?? true,
          showBrushCursor: saved.showBrushCursor ?? true,
          allowPenToType: saved.allowPenToType ?? false,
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
    scheduleSave(get);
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
}));
