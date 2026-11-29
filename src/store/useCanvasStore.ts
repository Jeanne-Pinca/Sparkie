import { create } from 'zustand';

// Lightweight ephemeral map so newly added board items & docked swatches play GPU pop animations (never on board load)
const freshItemTimestamps = new Map<string, number>();
export function markFreshItem(id: string) {
  freshItemTimestamps.set(id, Date.now());
}
export function isFreshItem(id: string): boolean {
  const ts = freshItemTimestamps.get(id);
  if (!ts) return false;
  if (Date.now() - ts < 1400) return true;
  freshItemTimestamps.delete(id);
  return false;
}
import {
  createBoard,
  deleteBoard,
  deleteStudioFolder,
  duplicateBoard,
  listBoards,
  listBoardSummaries,
  listStudioFolders,
  loadBoard,
  loadBoardFileHandle,
  saveBoard,
  saveBoardFileHandle,
  saveStudioFolder as persistStudioFolder,
  setActiveBoardId,
  DEFAULT_BOARD_ID,
} from '../db/storage';
import {
  getDisplayFileName,
  openSparkieFileDialog,
  saveSparkieFile,
} from '../utils/sparkieFile';
import { combineSelection } from '../utils/selection';
import {
  buildFlattenedLayerTree,
  DEFAULT_ITEMS_FOLDER_ID,
  moveNodesInTree,
  nodeKey,
  type LayerNodeKind,
  type LayerNodeRef,
} from '../utils/layerTree';
import type {
  BoardSummary,
  BrushCursorStyle,
  BrushDynamicsConfig,
  BrushType,
  CanvasItem,
  CutoutMode,
  DottedShape,
  EraserMode,
  FrameItem,
  FramePreset,
  ImageItem,
  LassoMode,
  Layer,
  LayerBlendMode,
  LayerFolder,
  LiquifyMode,
  NoteItem,
  PaletteItem,
  PixelStampData,
  SelectionRegion,
  SparkieBrushPreset,
  SparkieProjectFile,
  StrokeItem,
  StudioFolder,
  SwatchItem,
  SymmetryAxis,
  TextItem,
  ThemeName,
  ToolPropId,
  ToolType,
  Viewport,
  WorkspaceTab,
  BoardTab,
} from '../types/canvas';

export type EyedropperTarget =
  | { type: 'palette'; itemId: string; triggeredByAlt?: boolean }
  | { type: 'brush'; triggeredByAlt?: boolean };

interface HistorySnapshot {
  items: CanvasItem[];
  strokes: StrokeItem[];
  layers: Layer[];
  folders: LayerFolder[];
}

const MAX_HISTORY = 50;

interface CanvasState {
  boardId: string;
  boardName: string;
  boardFolderId: string | null;
  boardFilePath: string | null;
  boardFileHandle: any | null;
  boardThumbnailUrl: string | null;
  boardsList: BoardSummary[];
  studioFolders: StudioFolder[];
  isSaving: boolean;
  activeTab: WorkspaceTab;
  boardTabs: BoardTab[];
  activeBoardTabId: string;
  isBrowserSplit: boolean;
  browserSplitRatio: number;
  browserIsHibernated: boolean;
  layersPanelOpen: boolean;
  items: CanvasItem[];
  strokes: StrokeItem[];
  layers: Layer[];
  folders: LayerFolder[];
  activeLayerId: string;
  selectedLayerKeys: string[];
  past: HistorySnapshot[];
  future: HistorySnapshot[];
  selectedIds: string[];
  selectedStrokeIds: string[];
  deletingIds: string[];
  tool: ToolType;
  brushColor: string;
  brushSize: number;
  brushOpacity: number;
  brushDensity: number;
  brushHardness: number;
  brushTexture: number;
  oilPaintAmount: number;
  oilColorStretch: number;
  subColorMix: number;
  brushThickness: number;
  brushAngle: number;
  brushFollowDirection: boolean;
  brushSpacing: number;
  startTaper: number;
  endTaper: number;
  sizeDynamics: BrushDynamicsConfig;
  opacityDynamics: BrushDynamicsConfig;
  densityDynamics: BrushDynamicsConfig;
  paintAmountDynamics: BrushDynamicsConfig;
  visibleToolProps: ToolPropId[];
  savedBrushPresets: SparkieBrushPreset[];
  activeBrushPresetId: string | null;
  customFramePresets: FramePreset[];
  activeFramePresetId: string;
  presetColors: string[];
  primaryColor: string;
  secondaryColor: string;
  activeColorSlot: 'primary' | 'secondary';
  isTransparentColor: boolean;
  eraserMode: EraserMode;
  lassoMode: LassoMode;
  liquifyMode: LiquifyMode;
  liquifySize: number;
  liquifyStrength: number;
  liquifyOpacity: number;
  liquifyUsePressure: boolean;
  liquifyPressureCurve: [number, number, number, number];
  dottedShape: DottedShape;
  dottedLength: number;
  dottedSpacing: number;
  dottedScatter: number;
  dottedSizeJitter: number;
  dottedOpacityJitter: number;
  brushCursorStyle: BrushCursorStyle;
  showToolIconCursor: boolean;
  bucketTolerance: number;
  bucketReferOtherLayers: boolean;
  bucketExpand: number;
  cutoutMode: CutoutMode;
  cutoutFeather: number;
  cutoutTolerance: number;
  cutoutStabilization: number;
  cutoutSmoothness: number;
  cutoutStickerBorder: boolean;
  symmetryAxis: SymmetryAxis;
  symmetryPos: { x: number; y: number } | null;
  canvasFlippedX: boolean;
  canvasRotation: number;
  selectionRegion: SelectionRegion;
  stabilization: number;
  pressureCurve: [number, number, number, number];
  pressureAffectsSize: boolean;
  pressureAffectsOpacity: boolean;
  showDotGrid: boolean;
  showBrushCursor: boolean;
  allowPenToType: boolean;
  autoHideTitleBar: boolean;
  smoothZoom: boolean;
  autoSaveMode: 'instant' | '30min';
  theme: ThemeName;
  viewport: Viewport;
  grayscaleMode: boolean;
  alwaysOnTop: boolean;
  dockTargetPaletteId: string | null;
  dockInsertIndex: number | null;
  dockPullState: { paletteId: string; swatchHex: string; worldX: number; worldY: number } | null;
  eyedropperTarget: EyedropperTarget | null;
  eyedropperPreviewHex: string | null;
  isLoaded: boolean;
  toast: string | null;
  loadingMessage: string | null;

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
  setBrushDensity: (density: number) => void;
  setBrushHardness: (hardness: number) => void;
  setBrushTexture: (texture: number) => void;
  setOilPaintAmount: (amount: number) => void;
  setOilColorStretch: (stretch: number) => void;
  setSubColorMix: (mix: number) => void;
  setBrushThickness: (thickness: number) => void;
  setBrushAngle: (angle: number) => void;
  toggleBrushFollowDirection: () => void;
  setBrushSpacing: (spacing: number) => void;
  setStartTaper: (taper: number) => void;
  setEndTaper: (taper: number) => void;
  setSizeDynamics: (patch: Partial<BrushDynamicsConfig>) => void;
  setOpacityDynamics: (patch: Partial<BrushDynamicsConfig>) => void;
  setDensityDynamics: (patch: Partial<BrushDynamicsConfig>) => void;
  setPaintAmountDynamics: (patch: Partial<BrushDynamicsConfig>) => void;
  toggleToolPropVisible: (propId: ToolPropId) => void;
  saveBrushPreset: (name: string) => void;
  applyBrushPreset: (id: string) => void;
  deleteBrushPreset: (id: string) => void;
  setActiveFramePresetId: (id: string) => void;
  saveFramePreset: (name: string, width: number, height: number) => void;
  deleteFramePreset: (id: string) => void;
  setPresetColor: (index: number, hex: string) => void;
  selectColorSlot: (slot: 'primary' | 'secondary') => void;
  swapColorSlots: () => void;
  toggleTransparentColor: () => void;
  setEraserMode: (mode: EraserMode) => void;
  setLassoMode: (mode: LassoMode) => void;
  setLiquifyMode: (mode: LiquifyMode) => void;
  setLiquifySize: (size: number) => void;
  setLiquifyStrength: (strength: number) => void;
  setLiquifyOpacity: (opacity: number) => void;
  toggleLiquifyUsePressure: () => void;
  setLiquifyPressureCurve: (curve: [number, number, number, number]) => void;
  setDottedShape: (shape: DottedShape) => void;
  setDottedLength: (length: number) => void;
  setDottedSpacing: (spacing: number) => void;
  setDottedScatter: (scatter: number) => void;
  setDottedSizeJitter: (jitter: number) => void;
  setDottedOpacityJitter: (jitter: number) => void;
  setBrushCursorStyle: (style: BrushCursorStyle) => void;
  toggleShowToolIconCursor: () => void;
  setBucketTolerance: (tolerance: number) => void;
  toggleBucketReferOtherLayers: () => void;
  setBucketExpand: (expand: number) => void;
  setCutoutMode: (mode: CutoutMode) => void;
  setCutoutFeather: (feather: number) => void;
  setCutoutTolerance: (tol: number) => void;
  setCutoutStabilization: (val: number) => void;
  setCutoutSmoothness: (val: number) => void;
  toggleCutoutStickerBorder: () => void;
  setSymmetryAxis: (axis: SymmetryAxis) => void;
  setSymmetryPos: (pos: { x: number; y: number } | null) => void;
  toggleCanvasFlip: () => void;
  setCanvasRotation: (deg: number) => void;
  resetCanvasRotation: () => void;
  commitLiquifyRegion: (cutRegion: SelectionRegion, stamp: PixelStampData) => string;
  patchStrokeStampUrl: (strokeId: string, dataUrl: string) => void;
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
  setPressureCurve: (curve: [number, number, number, number]) => void;
  togglePressureAffectsSize: () => void;
  togglePressureAffectsOpacity: () => void;
  toggleDotGrid: () => void;
  toggleBrushCursor: () => void;
  toggleAllowPenToType: () => void;
  toggleAutoHideTitleBar: () => void;
  toggleSmoothZoom: () => void;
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
  setLoadingMessage: (msg: string | null) => void;

  // Board & File Management
  setBoardName: (name: string) => void;
  setBoardThumbnail: (url: string) => void;
  refreshBoardsList: () => Promise<void>;
  refreshStudioFolders: () => Promise<void>;
  loadBoardById: (id: string) => Promise<void>;
  createNewBoard: (name?: string, folderId?: string | null) => Promise<string>;
  duplicateBoardById: (id: string) => Promise<string | undefined>;
  deleteBoardById: (id: string) => Promise<void>;
  renameBoardById: (id: string, name: string) => Promise<void>;
  setBoardFolder: (boardId: string, folderId: string | null) => Promise<void>;
  saveStudioFolder: (folder: StudioFolder) => Promise<void>;
  deleteStudioFolder: (folderId: string) => Promise<void>;
  saveToSparkieFile: (saveAs?: boolean) => Promise<void>;
  openSparkieFile: () => Promise<void>;
  importSparkieProject: (
    project: SparkieProjectFile,
    fileName?: string,
    handle?: any
  ) => Promise<void>;

  // Item CRUD
  addImage: (
    src: string,
    name: string,
    x: number,
    y: number,
    width: number,
    height: number,
    extra?: Partial<ImageItem>
  ) => void;
  addNote: (x: number, y: number) => void;
  addText: (x: number, y: number) => void;
  addPalette: (x: number, y: number) => void;
  addPaletteWithSwatches: (
    x: number,
    y: number,
    title: string,
    swatches: { hex: string; label: string }[]
  ) => void;
  addFrame: (
    x: number,
    y: number,
    preset?: FramePreset,
    customSize?: { width: number; height: number; topLeft?: boolean }
  ) => void;
  addSwatchCard: (hex: string, label: string, x: number, y: number) => void;
  setDockTargetPaletteId: (
    id: string | null,
    insertIndex?: number | null,
    pullState?: { paletteId: string; swatchHex: string; worldX: number; worldY: number } | null
  ) => void;
  dockSwatchIntoPalette: (swatchId: string, paletteId: string, insertIndex?: number | null) => void;
  updateItem: (id: string, patch: Partial<CanvasItem>) => void;
  moveItems: (positions: Record<string, { x: number; y: number }>) => void;
  deleteItem: (id: string) => void;
  deleteSelected: () => void;
  bringToFront: (id: string) => void;

  // Browser Tab Strip & Split-Screen Actions
  setBrowserSplit: (isSplit: boolean) => void;
  toggleBrowserSplit: () => void;
  setBrowserSplitRatio: (ratio: number) => void;
  setBrowserIsHibernated: (hibernated: boolean) => void;
  addBoardTab: (name?: string) => void;
  addViewTabOfCurrentCanvas: () => void;
  closeBoardTab: (id: string) => void;
  setActiveBoardTabId: (id: string) => void;
  renameBoardTab: (id: string, name: string) => void;

  // Layers & Folders (CSP Hierarchy)
  setActiveTab: (tab: WorkspaceTab) => void;
  toggleLayersPanel: () => void;
  setSelectedLayerKeys: (keys: string[]) => void;
  addLayer: () => void;
  addLayerToFrame: (frameId: string) => string | null;
  ensureFrameSketchLayer: (frameId: string) => string | null;
  clearActiveLayer: () => void;
  deleteLayer: (id: string) => void;
  setActiveLayer: (id: string) => void;
  toggleLayerVisibility: (id: string) => void;
  toggleLayerLock: (id: string) => void;
  setLayerOpacity: (id: string, opacity: number) => void;
  setLayerBlendMode: (id: string, blendMode: LayerBlendMode) => void;
  toggleLayerAlphaLock: (id: string) => void;
  toggleLayerClipBelow: (id: string) => void;
  renameLayer: (id: string, name: string) => void;
  moveLayer: (id: string, dir: 'up' | 'down') => void;
  reorderStackEntry: (
    kind: 'folder' | 'layer' | 'item',
    id: string,
    action: 'up' | 'down' | 'top' | 'bottom'
  ) => void;
  toggleItemVisibility: (id: string) => void;
  toggleItemLock: (id: string) => void;
  setItemOpacity: (id: string, opacity: number) => void;
  renameItem: (id: string, name: string) => void;
  addFolder: (name?: string, parentId?: string | null) => void;
  deleteFolder: (id: string) => void;
  ungroupFolder: (id: string) => void;
  renameFolder: (id: string, name: string) => void;
  toggleFolderCollapsed: (id: string) => void;
  toggleFrameCollapsed: (id: string) => void;
  toggleFolderVisibility: (id: string) => void;
  toggleFolderLock: (id: string) => void;
  setFolderOpacity: (id: string, opacity: number) => void;
  moveTreeNodes: (
    dragNodes: LayerNodeRef[],
    target: LayerNodeRef,
    position: 'above' | 'below' | 'inside'
  ) => void;
  groupNodesInFolder: (nodes: LayerNodeRef[]) => void;
  duplicateLayerNode: (kind: LayerNodeKind, id: string) => void;
  mergeSketchLayerDown: (layerId: string) => void;
  addStroke: (stroke: StrokeItem) => void;
  deleteStroke: (id: string) => void;
  setSelectedStrokeIds: (ids: string[]) => void;
  moveStrokes: (ids: string[], dx: number, dy: number) => void;
  deleteSelectedStrokes: () => void;
  clearStrokes: () => void;
  clearBoard: () => void;
  resetViewport: () => void;
}

const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

const DEFAULT_FOLDERS: LayerFolder[] = [
  {
    id: DEFAULT_ITEMS_FOLDER_ID,
    name: 'Board Items',
    visible: true,
    opacity: 1,
    collapsed: false,
    parentId: null,
    order: 1,
  },
];

const STARTER_ITEMS: CanvasItem[] = [
  {
    id: 'starter-palette',
    type: 'palette',
    x: 110,
    y: 120,
    width: 244,
    height: 276,
    zIndex: 1,
    parentId: DEFAULT_ITEMS_FOLDER_ID,
    order: 1,
    opacity: 1,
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
    parentId: DEFAULT_ITEMS_FOLDER_ID,
    order: 2,
    opacity: 1,
    title: 'Welcome to Sparkie ✦',
    content:
      'Made by an artist; for artists.\n\n• Drag & drop or Ctrl+V images anywhere\n• Click any hex swatch to copy\n• Hold Space + drag to pan, scroll to zoom\n• Press Tab to hide/show workspace panels!',
    bgColor: '#FFE8F0',
  },
];

let saveTimer: ReturnType<typeof setTimeout> | null = null;
let toastTimer: ReturnType<typeof setTimeout> | null = null;

interface SavedToolSettings {
  brushSize: number;
  brushOpacity: number;
  brushDensity: number;
  brushHardness: number;
  brushTexture: number;
  oilPaintAmount: number;
  oilColorStretch: number;
  subColorMix: number;
  brushThickness: number;
  brushAngle: number;
  brushFollowDirection: boolean;
  brushSpacing: number;
  startTaper: number;
  endTaper: number;
  stabilization: number;
  sizeDynamics: BrushDynamicsConfig;
  opacityDynamics: BrushDynamicsConfig;
  densityDynamics: BrushDynamicsConfig;
  paintAmountDynamics: BrushDynamicsConfig;
}

export const BUILT_IN_FRAME_PRESETS: FramePreset[] = [
  { id: 'frame-thumb-16x9', name: '16:9 Thumbnail', width: 640, height: 360, aspectLabel: '16:9', builtIn: true },
  { id: 'frame-portrait-4x5', name: '4:5 Portrait', width: 480, height: 600, aspectLabel: '4:5', builtIn: true },
  { id: 'frame-square-1x1', name: '1:1 Square', width: 520, height: 520, aspectLabel: '1:1', builtIn: true },
  { id: 'frame-cinema-21x9', name: '21:9 Cinema', width: 735, height: 315, aspectLabel: '21:9', builtIn: true },
  { id: 'frame-a4', name: 'A4 Page', width: 500, height: 707, aspectLabel: 'A4', builtIn: true },
  { id: 'frame-webtoon', name: 'Webtoon Strip', width: 400, height: 960, aspectLabel: 'Strip', builtIn: true },
];

const FRAME_PRESETS_STORAGE_KEY = 'sparkie_custom_frame_presets_v1';

function loadCustomFramePresets(): FramePreset[] {
  try {
    const raw = localStorage.getItem(FRAME_PRESETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistCustomFramePresets(presets: FramePreset[]): void {
  try {
    localStorage.setItem(FRAME_PRESETS_STORAGE_KEY, JSON.stringify(presets));
  } catch {
    // Non-critical storage quota fallback
  }
}

const TOOL_SETTINGS_STORAGE_KEY = 'sparkie_default_tool_settings_v1';
const PERSISTED_BRUSH_TOOLS = new Set<string>([
  'fountain',
  'pencil',
  'denseSketch',
  'soft',
  'oil',
  'highlighter',
  'dotted',
  'eraser',
]);

function loadSavedToolSettingsMap(): Record<string, Partial<SavedToolSettings>> {
  try {
    const raw = localStorage.getItem(TOOL_SETTINGS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

const toolSettingsCache: Record<string, Partial<SavedToolSettings>> = loadSavedToolSettingsMap();

function persistCurrentToolSettings(state: CanvasState): void {
  if (!PERSISTED_BRUSH_TOOLS.has(state.tool)) return;
  toolSettingsCache[state.tool] = {
    brushSize: state.brushSize,
    brushOpacity: state.brushOpacity,
    brushDensity: state.brushDensity,
    brushHardness: state.brushHardness,
    brushTexture: state.brushTexture,
    oilPaintAmount: state.oilPaintAmount,
    oilColorStretch: state.oilColorStretch,
    subColorMix: state.subColorMix,
    brushThickness: state.brushThickness,
    brushAngle: state.brushAngle,
    brushFollowDirection: state.brushFollowDirection,
    brushSpacing: state.brushSpacing,
    startTaper: state.startTaper,
    endTaper: state.endTaper,
    stabilization: state.stabilization,
    sizeDynamics: { ...state.sizeDynamics },
    opacityDynamics: { ...state.opacityDynamics },
    densityDynamics: { ...state.densityDynamics },
    paintAmountDynamics: { ...state.paintAmountDynamics },
  };
  try {
    localStorage.setItem(TOOL_SETTINGS_STORAGE_KEY, JSON.stringify(toolSettingsCache));
  } catch {
    // Non-critical storage quota fallback
  }
}

const DEFAULT_LAYERS: Layer[] = [
  {
    id: 'layer-1',
    name: 'Sketch Layer 1',
    visible: true,
    opacity: 1,
    zIndex: 10,
    parentId: null,
    order: 2,
  },
];

function ensureBoardItemsFolder(
  folders: LayerFolder[],
  layers: Layer[],
  items: CanvasItem[]
): { folders: LayerFolder[]; parentId: string } {
  if (folders.some((f) => f.id === DEFAULT_ITEMS_FOLDER_ID)) {
    return { folders, parentId: DEFAULT_ITEMS_FOLDER_ID };
  }
  const order = getNextOrderInParent(layers, folders, items, null);
  const recreated: LayerFolder = {
    id: DEFAULT_ITEMS_FOLDER_ID,
    name: 'Board Items',
    visible: true,
    opacity: 1,
    collapsed: false,
    parentId: null,
    order,
  };
  return { folders: [...folders, recreated], parentId: DEFAULT_ITEMS_FOLDER_ID };
}

function getNextOrderInParent(
  layers: Layer[],
  folders: LayerFolder[],
  items: CanvasItem[],
  parentId: string | null
): number {
  let max = 0;
  for (const f of folders) {
    if ((f.parentId ?? null) === parentId) max = Math.max(max, f.order ?? 0);
  }
  for (const l of layers) {
    if ((l.parentId ?? null) === parentId) max = Math.max(max, l.order ?? l.zIndex ?? 0);
  }
  for (const it of items) {
    if ((it.parentId ?? null) === parentId) max = Math.max(max, it.order ?? it.zIndex ?? 0);
  }
  return max + 1;
}

function persistNow(state: CanvasState): Promise<void> {
  if (!state.isLoaded) return Promise.resolve();
  return saveBoard({
    id: state.boardId,
    name: state.boardName,
    folderId: state.boardFolderId,
    filePath: state.boardFilePath,
    thumbnailUrl: state.boardThumbnailUrl || undefined,
    items: state.items,
    strokes: state.strokes,
    layers: state.layers,
    folders: state.folders,
    savedBrushPresets: state.savedBrushPresets,
    viewport: state.viewport,
    theme: state.theme,
    stabilization: state.stabilization,
    pressureCurve: state.pressureCurve,
    pressureAffectsSize: state.pressureAffectsSize,
    pressureAffectsOpacity: state.pressureAffectsOpacity,
    showDotGrid: state.showDotGrid,
    showBrushCursor: state.showBrushCursor,
    allowPenToType: state.allowPenToType,
    autoSaveMode: state.autoSaveMode,
  });
}

function scheduleSave(get: () => CanvasState) {
  // Always persist crash-recovery state to IndexedDB on idle so a crash never loses artwork!
  if (saveTimer) clearTimeout(saveTimer);
  const delay = get().autoSaveMode === 'instant' ? 1200 : 2800;
  saveTimer = setTimeout(() => {
    const run = () => {
      void persistNow(get());
    };
    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      (
        window as unknown as {
          requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => void;
        }
      ).requestIdleCallback(run, { timeout: 2000 });
    } else {
      run();
    }
  }, delay);
}

export const useCanvasStore = create<CanvasState>((set, get) => ({
  boardId: DEFAULT_BOARD_ID,
  boardName: 'My Studio Board',
  boardFolderId: null,
  boardFilePath: null,
  boardFileHandle: null,
  boardThumbnailUrl: null,
  boardsList: [],
  studioFolders: [],
  isSaving: false,
  activeTab: 'canvas',
  boardTabs: [{ id: DEFAULT_BOARD_ID, boardId: DEFAULT_BOARD_ID, name: 'My Studio Board' }],
  activeBoardTabId: DEFAULT_BOARD_ID,
  isBrowserSplit: false,
  browserSplitRatio: 0.38,
  browserIsHibernated: false,
  layersPanelOpen: false,
  items: STARTER_ITEMS,
  strokes: [],
  layers: DEFAULT_LAYERS,
  folders: DEFAULT_FOLDERS,
  activeLayerId: 'layer-1',
  selectedLayerKeys: [nodeKey('layer', 'layer-1')],
  past: [],
  future: [],
  selectedIds: [],
  selectedStrokeIds: [],
  deletingIds: [],
  tool: 'select',
  brushColor: '#3D2530',
  brushSize: 5,
  brushOpacity: 1,
  brushDensity: 1,
  brushHardness: 0.4,
  brushTexture: 0.35,
  oilPaintAmount: 0.82,
  oilColorStretch: 0.2,
  subColorMix: 0.21,
  brushThickness: 1,
  brushAngle: 0,
  brushFollowDirection: true,
  brushSpacing: 0.25,
  startTaper: 0.2,
  endTaper: 0.2,
  sizeDynamics: { penPressure: true, velocity: false, minValue: 0.15 },
  opacityDynamics: { penPressure: true, velocity: false, minValue: 0.25 },
  densityDynamics: { penPressure: false, velocity: false, minValue: 0.4 },
  paintAmountDynamics: { penPressure: false, velocity: false, minValue: 0.35 },
  visibleToolProps: [
    'brushSize',
    'opacity',
    'density',
    'hardness',
    'texture',
    'paintAmount',
    'colorStretch',
    'subColorMix',
    'stabilization',
  ],
  savedBrushPresets: [],
  activeBrushPresetId: null,
  customFramePresets: loadCustomFramePresets(),
  activeFramePresetId: BUILT_IN_FRAME_PRESETS[0].id,
  presetColors: ['#3D2530', '#E57399', '#2A9D8F', '#F4A261'],
  primaryColor: '#3D2530',
  secondaryColor: '#E57399',
  activeColorSlot: 'primary',
  isTransparentColor: false,
  eraserMode: 'precise',
  lassoMode: 'replace',
  liquifyMode: 'push',
  liquifySize: 56,
  liquifyStrength: 0.25,
  liquifyOpacity: 1,
  liquifyUsePressure: true,
  liquifyPressureCurve: [0.25, 0.35, 0.75, 0.85],
  dottedShape: 'circle',
  dottedLength: 1,
  dottedSpacing: 1.8,
  dottedScatter: 0,
  dottedSizeJitter: 0,
  dottedOpacityJitter: 0,
  brushCursorStyle: 'circleDot',
  showToolIconCursor: true,
  bucketTolerance: 32,
  bucketReferOtherLayers: true,
  bucketExpand: 1,
  cutoutMode: 'freehand',
  cutoutFeather: 2,
  cutoutTolerance: 28,
  cutoutStabilization: 55,
  cutoutSmoothness: 40,
  cutoutStickerBorder: false,
  symmetryAxis: 'off',
  symmetryPos: null,
  canvasFlippedX: false,
  canvasRotation: 0,
  selectionRegion: [],
  stabilization: 25,
  pressureCurve: [0.25, 0.35, 0.75, 0.85],
  pressureAffectsSize: true,
  pressureAffectsOpacity: true,
  showDotGrid: true,
  showBrushCursor: true,
  allowPenToType: false,
  autoHideTitleBar: true,
  smoothZoom: true,
  autoSaveMode: '30min',
  theme: 'babypink',
  viewport: { x: 0, y: 0, zoom: 1 },
  grayscaleMode: false,
  alwaysOnTop: false,
  dockTargetPaletteId: null,
  dockInsertIndex: null,
  dockPullState: null,
  eyedropperTarget: null,
  eyedropperPreviewHex: null,
  isLoaded: false,
  toast: null,
  loadingMessage: null,

  hydrate: async () => {
    try {
      const [saved, allBoards, allFolders] = await Promise.all([
        loadBoard(),
        listBoardSummaries(),
        listStudioFolders(),
      ]);
      set({
        boardsList: Array.isArray(allBoards) ? allBoards : [],
        studioFolders: Array.isArray(allFolders) ? allFolders : [],
      });
      if (saved) {
        const hasSavedFolders = Array.isArray(saved.folders);
        const loadedFolders: LayerFolder[] = hasSavedFolders
          ? saved.folders!
          : DEFAULT_FOLDERS;
        const defaultItemParent = hasSavedFolders ? null : DEFAULT_ITEMS_FOLDER_ID;

        const loadedItems = Array.isArray(saved.items)
          ? saved.items.map((it, idx) => ({
              ...it,
              parentId: it.parentId !== undefined ? it.parentId : defaultItemParent,
              order: it.order ?? it.zIndex ?? idx + 1,
              opacity: it.opacity ?? 1,
            }))
          : [];

        const loadedLayers =
          Array.isArray(saved.layers) && saved.layers.length > 0
            ? saved.layers.map((l, idx) => ({
                ...l,
                zIndex: l.zIndex ?? 10 + idx,
                parentId: l.parentId !== undefined ? l.parentId : null,
                order: l.order ?? l.zIndex ?? 10 + idx,
              }))
            : DEFAULT_LAYERS;

        const activeId = loadedLayers[loadedLayers.length - 1].id;
        const targetBoardId = saved.id || DEFAULT_BOARD_ID;
        const savedHandle = await loadBoardFileHandle(targetBoardId);
        set({
          boardId: targetBoardId,
          boardName: saved.name || 'My Studio Board',
          boardFolderId: saved.folderId ?? null,
          boardFilePath: saved.filePath ?? null,
          boardFileHandle: savedHandle,
          boardThumbnailUrl: saved.thumbnailUrl ?? null,
          boardTabs: [{ id: targetBoardId, boardId: targetBoardId, name: saved.name || 'My Studio Board' }],
          activeBoardTabId: targetBoardId,
          items: loadedItems,
          strokes: Array.isArray(saved.strokes) ? saved.strokes : [],
          layers: loadedLayers,
          folders: loadedFolders,
          savedBrushPresets: Array.isArray(saved.savedBrushPresets) ? saved.savedBrushPresets : [],
          activeLayerId: activeId,
          selectedLayerKeys: [nodeKey('layer', activeId)],
          past: [],
          future: [],
          viewport: saved.viewport || { x: 0, y: 0, zoom: 1 },
          theme: saved.theme || 'babypink',
          stabilization: saved.stabilization ?? 25,
          pressureCurve: saved.pressureCurve ?? [0.25, 0.35, 0.75, 0.85],
          pressureAffectsSize: saved.pressureAffectsSize ?? true,
          pressureAffectsOpacity: saved.pressureAffectsOpacity ?? true,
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

  setBoardName: (name: string) => {
    const trimmed = name.trim() || 'Untitled Board';
    set((s) => ({
      boardName: trimmed,
      boardTabs: s.boardTabs.map((t) => (t.id === s.activeBoardTabId ? { ...t, name: trimmed } : t)),
    }));
    scheduleSave(get);
    void get().refreshBoardsList();
  },

  setBoardThumbnail: (url: string) => {
    set({ boardThumbnailUrl: url });
    scheduleSave(get);
  },

  refreshBoardsList: async () => {
    const boards = await listBoardSummaries();
    set({ boardsList: boards });
  },

  refreshStudioFolders: async () => {
    const folders = await listStudioFolders();
    set({ studioFolders: folders });
  },

  loadBoardById: async (id: string) => {
    await persistNow(get());
    const saved = await loadBoard(id);
    if (!saved) return;

    const hasSavedFolders = Array.isArray(saved.folders) && saved.folders.length > 0;
    const loadedFolders = hasSavedFolders ? saved.folders! : DEFAULT_FOLDERS;
    const defaultItemParent = hasSavedFolders ? null : DEFAULT_ITEMS_FOLDER_ID;

    const loadedItems = Array.isArray(saved.items)
      ? saved.items.map((it, idx) => ({
          ...it,
          parentId: it.parentId !== undefined ? it.parentId : defaultItemParent,
          order: it.order ?? it.zIndex ?? idx + 1,
          opacity: it.opacity ?? 1,
        }))
      : [];

    const loadedLayers =
      Array.isArray(saved.layers) && saved.layers.length > 0
        ? saved.layers.map((l, idx) => ({
            ...l,
            zIndex: l.zIndex ?? 10 + idx,
            parentId: l.parentId !== undefined ? l.parentId : null,
            order: l.order ?? l.zIndex ?? 10 + idx,
          }))
        : DEFAULT_LAYERS;

    const activeId = loadedLayers[loadedLayers.length - 1].id;
    const curTabs = get().boardTabs;
    const existingTab = curTabs.find((t) => (t.boardId ?? t.id) === saved.id && !t.isViewClone);
    const nextTabId = existingTab ? existingTab.id : saved.id;
    const nextBoardTabs = existingTab
      ? curTabs.map((t) => (t.id === existingTab.id ? { ...t, name: saved.name || 'Untitled Board' } : t))
      : [...curTabs, { id: saved.id, boardId: saved.id, name: saved.name || 'Untitled Board' }];

    const savedHandle = await loadBoardFileHandle(saved.id);
    set({
      boardId: saved.id,
      boardName: saved.name || 'Untitled Board',
      boardFolderId: saved.folderId ?? null,
      boardFilePath: saved.filePath ?? null,
      boardFileHandle: savedHandle,
      boardThumbnailUrl: saved.thumbnailUrl ?? null,
      items: loadedItems,
      strokes: Array.isArray(saved.strokes) ? saved.strokes : [],
      layers: loadedLayers,
      folders: loadedFolders,
      savedBrushPresets: Array.isArray(saved.savedBrushPresets) ? saved.savedBrushPresets : [],
      activeLayerId: activeId,
      selectedLayerKeys: [nodeKey('layer', activeId)],
      past: [],
      future: [],
      viewport: saved.viewport || { x: 0, y: 0, zoom: 1 },
      theme: saved.theme || 'babypink',
      stabilization: saved.stabilization ?? 25,
      pressureCurve: saved.pressureCurve ?? [0.25, 0.35, 0.75, 0.85],
      pressureAffectsSize: saved.pressureAffectsSize ?? true,
      pressureAffectsOpacity: saved.pressureAffectsOpacity ?? true,
      showDotGrid: saved.showDotGrid ?? true,
      showBrushCursor: saved.showBrushCursor ?? true,
      allowPenToType: saved.allowPenToType ?? false,
      autoSaveMode: saved.autoSaveMode ?? '30min',
      activeTab: 'canvas',
      boardTabs: nextBoardTabs,
      activeBoardTabId: nextTabId,
    });

    await setActiveBoardId(saved.id);
    await get().refreshBoardsList();
  },

  createNewBoard: async (name?: string, folderId?: string | null) => {
    const cur = get();
    await persistNow(cur);
    const starterItems = STARTER_ITEMS.map((it) => ({
      ...it,
      id: `${it.id}-${uid()}`,
    })) as CanvasItem[];
    const newBoard = await createBoard(name, folderId, {
      items: starterItems,
      folders: DEFAULT_FOLDERS.map((f) => ({ ...f })),
      layers: DEFAULT_LAYERS.map((l) => ({ ...l })),
      theme: cur.theme,
      savedBrushPresets: cur.savedBrushPresets,
    });
    await get().loadBoardById(newBoard.id);
    get().showToast(`Created "${newBoard.name}" ✦`);
    return newBoard.id;
  },

  duplicateBoardById: async (id: string) => {
    const dup = await duplicateBoard(id);
    if (dup) {
      await get().refreshBoardsList();
      get().showToast(`Duplicated "${dup.name}" ✦`);
      return dup.id;
    }
    return undefined;
  },

  deleteBoardById: async (id: string) => {
    const isCurrent = get().boardId === id;
    await deleteBoard(id);
    await get().refreshBoardsList();
    if (isCurrent) {
      const remaining = await listBoards();
      if (remaining.length > 0) {
        await get().loadBoardById(remaining[0].id);
      } else {
        const cur = get();
        const starterItems = STARTER_ITEMS.map((it) => ({
          ...it,
          id: `${it.id}-${uid()}`,
        })) as CanvasItem[];
        const fresh = await createBoard('My Studio Board', null, {
          items: starterItems,
          folders: DEFAULT_FOLDERS.map((f) => ({ ...f })),
          layers: DEFAULT_LAYERS.map((l) => ({ ...l })),
          theme: cur.theme,
          savedBrushPresets: cur.savedBrushPresets,
        });
        await get().loadBoardById(fresh.id);
      }
    }
    get().showToast('Board deleted');
  },

  renameBoardById: async (id: string, name: string) => {
    const trimmed = name.trim() || 'Untitled Board';
    if (get().boardId === id) {
      get().setBoardName(trimmed);
    } else {
      const b = await loadBoard(id);
      if (b) {
        await saveBoard({ ...b, name: trimmed });
        await get().refreshBoardsList();
      }
    }
  },

  setBoardFolder: async (boardId: string, folderId: string | null) => {
    if (get().boardId === boardId) {
      set({ boardFolderId: folderId });
      await persistNow(get());
    } else {
      const b = await loadBoard(boardId);
      if (b) {
        await saveBoard({ ...b, folderId });
      }
    }
    await get().refreshBoardsList();
  },

  saveStudioFolder: async (folder: StudioFolder) => {
    await persistStudioFolder(folder);
    await get().refreshStudioFolders();
    get().showToast(`Saved folder "${folder.name}" ✦`);
  },

  deleteStudioFolder: async (folderId: string) => {
    await deleteStudioFolder(folderId);
    await Promise.all([get().refreshStudioFolders(), get().refreshBoardsList()]);
    get().showToast('Folder deleted');
  },

  saveToSparkieFile: async (saveAs = false) => {
    const s = get();
    try {
      set({ isSaving: true });
      const result = await saveSparkieFile(
        {
          id: s.boardId,
          name: s.boardName,
          folderId: s.boardFolderId,
          thumbnailUrl: s.boardThumbnailUrl || undefined,
          viewport: s.viewport,
          theme: s.theme,
          layers: s.layers,
          folders: s.folders,
          items: s.items,
          strokes: s.strokes,
          savedBrushPresets: s.savedBrushPresets,
          stabilization: s.stabilization,
          showDotGrid: s.showDotGrid,
        },
        {
          existingHandle: saveAs ? undefined : s.boardFileHandle,
          existingPath: saveAs ? null : s.boardFilePath,
          saveAs,
        }
      );

      const nextHandle = result.handle || s.boardFileHandle;
      if (nextHandle) {
        await saveBoardFileHandle(s.boardId, nextHandle);
      }
      set({
        boardFilePath: result.fileName,
        boardFileHandle: nextHandle,
        isSaving: false,
      });
      await persistNow(get());
      await get().refreshBoardsList();
      get().showToast(`Saved "${result.displayName}" ✦`);
    } catch (err: any) {
      set({ isSaving: false });
      if (err?.message !== 'Save cancelled') {
        get().showToast(err?.message || 'Failed to save project');
      }
    }
  },

  openSparkieFile: async () => {
    try {
      const { project, fileName, handle } = await openSparkieFileDialog();
      await get().importSparkieProject(project, fileName, handle);
    } catch (err: any) {
      if (err?.message !== 'Open cancelled') {
        get().showToast(err?.message || 'Failed to open project');
      }
    }
  },

  importSparkieProject: async (project, fileName, handle) => {
    await persistNow(get());

    const boardId = project.board.id || `board-${Date.now().toString(36)}`;
    const cleanFileName = fileName ? getDisplayFileName(fileName).replace(/\.sparkie$/i, '') : '';
    const boardName = project.board.name || cleanFileName || 'Imported Board';

    const hasFolders = Array.isArray(project.folders) && project.folders.length > 0;
    const loadedFolders = hasFolders ? project.folders : DEFAULT_FOLDERS;
    const defaultItemParent = hasFolders ? null : DEFAULT_ITEMS_FOLDER_ID;

    const loadedItems = (project.items || []).map((it, idx) => ({
      ...it,
      parentId: it.parentId !== undefined ? it.parentId : defaultItemParent,
      order: it.order ?? it.zIndex ?? idx + 1,
      opacity: it.opacity ?? 1,
    }));

    const loadedLayers =
      project.layers && project.layers.length > 0
        ? project.layers.map((l, idx) => ({
            ...l,
            zIndex: l.zIndex ?? 10 + idx,
            parentId: l.parentId !== undefined ? l.parentId : null,
            order: l.order ?? l.zIndex ?? 10 + idx,
          }))
        : DEFAULT_LAYERS;

    const activeId = loadedLayers[loadedLayers.length - 1].id;

    set({
      boardId,
      boardName,
      boardFolderId: project.board.folderId ?? null,
      boardFilePath: fileName || `${boardName}.sparkie`,
      boardFileHandle: handle || null,
      boardThumbnailUrl: project.board.thumbnailUrl || null,
      items: loadedItems,
      strokes: project.strokes || [],
      layers: loadedLayers,
      folders: loadedFolders,
      savedBrushPresets: project.savedBrushPresets || [],
      activeLayerId: activeId,
      selectedLayerKeys: [nodeKey('layer', activeId)],
      past: [],
      future: [],
      viewport: project.viewport || { x: 0, y: 0, zoom: 1 },
      theme: project.theme || 'babypink',
      stabilization: project.stabilization ?? 25,
      showDotGrid: project.showDotGrid ?? true,
      activeTab: 'canvas',
      boardTabs: [{ id: boardId, name: boardName }],
      activeBoardTabId: boardId,
    });

    await persistNow(get());
    await get().refreshBoardsList();
    get().showToast(`Loaded "${boardName}" ✦`);
  },

  pushHistory: () => {
    set((s) => ({
      past: [
        ...s.past.slice(-(MAX_HISTORY - 1)),
        { items: s.items, strokes: s.strokes, layers: s.layers, folders: s.folders },
      ],
      future: [],
    }));
  },

  undo: () => {
    const { past, items, strokes, layers, folders } = get();
    if (past.length === 0) return;
    const previous = past[past.length - 1];
    set({
      items: previous.items,
      strokes: previous.strokes,
      layers: previous.layers,
      folders: previous.folders,
      past: past.slice(0, -1),
      future: [{ items, strokes, layers, folders }, ...get().future].slice(0, MAX_HISTORY),
      selectedIds: [],
  selectedStrokeIds: [],
  deletingIds: [],
    });
    scheduleSave(get);
  },

  redo: () => {
    const { future, items, strokes, layers, folders } = get();
    if (future.length === 0) return;
    const next = future[0];
    set({
      items: next.items,
      strokes: next.strokes,
      layers: next.layers,
      folders: next.folders,
      past: [...get().past, { items, strokes, layers, folders }].slice(-MAX_HISTORY),
      future: future.slice(1),
      selectedIds: [],
  selectedStrokeIds: [],
  deletingIds: [],
    });
    scheduleSave(get);
  },

  setTool: (tool) => {
    // Save current tool's adjustments before switching away
    persistCurrentToolSettings(get());

    // Restore user's previously saved adjustments for this default brush / eraser if available!
    const savedForTool = PERSISTED_BRUSH_TOOLS.has(tool) ? toolSettingsCache[tool] : undefined;
    if (savedForTool) {
      set({
        tool,
        activeBrushPresetId: null,
        ...savedForTool,
        pressureAffectsSize: savedForTool.sizeDynamics?.penPressure ?? get().pressureAffectsSize,
        pressureAffectsOpacity:
          savedForTool.opacityDynamics?.penPressure ?? get().pressureAffectsOpacity,
      });
      return;
    }

    // First-time curated CSP-tuned signature defaults for Dense Sketch, Impasto Oil & Eraser
    if (tool === 'denseSketch') {
      set({
        tool,
        activeBrushPresetId: null,
        brushOpacity: 1,
        brushDensity: 0.76,
        brushHardness: 0.3,
        brushTexture: 0.32,
        oilPaintAmount: 0.79,
        oilColorStretch: 0.2,
        subColorMix: 0,
      });
      return;
    }
    if (tool === 'oil') {
      set({
        tool,
        activeBrushPresetId: null,
        brushOpacity: 1,
        brushDensity: 0.84,
        brushHardness: 1,
        brushTexture: 0.4,
        oilPaintAmount: 0.82,
        oilColorStretch: 0.2,
        subColorMix: 0.21,
      });
      return;
    }
    if (tool === 'eraser') {
      set({
        tool,
        activeBrushPresetId: null,
        brushOpacity: 1,
        brushDensity: 1,
        brushHardness: 0.85,
      });
      return;
    }
    set({ tool, activeBrushPresetId: null });
  },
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

  setBrushSize: (brushSize) => {
    set({ brushSize });
    persistCurrentToolSettings(get());
  },

  setBrushOpacity: (brushOpacity) => {
    set({ brushOpacity: Math.min(1, Math.max(0.05, brushOpacity)) });
    persistCurrentToolSettings(get());
  },

  setBrushDensity: (brushDensity) => {
    set({ brushDensity: Math.min(1, Math.max(0.05, brushDensity)) });
    persistCurrentToolSettings(get());
  },

  setBrushHardness: (brushHardness) => {
    set({ brushHardness: Math.min(1, Math.max(0, brushHardness)) });
    persistCurrentToolSettings(get());
  },

  setBrushTexture: (brushTexture) => {
    set({ brushTexture: Math.min(1, Math.max(0, brushTexture)) });
    persistCurrentToolSettings(get());
  },

  setBrushThickness: (brushThickness) => {
    set({ brushThickness: Math.min(1, Math.max(0.1, brushThickness)) });
    persistCurrentToolSettings(get());
  },

  setBrushAngle: (brushAngle) => {
    set({ brushAngle: Math.min(180, Math.max(0, Math.round(brushAngle))) });
    persistCurrentToolSettings(get());
  },

  toggleBrushFollowDirection: () => {
    set((s) => ({ brushFollowDirection: !s.brushFollowDirection }));
    persistCurrentToolSettings(get());
  },

  setBrushSpacing: (brushSpacing) => {
    set({ brushSpacing: Math.min(1, Math.max(0.05, brushSpacing)) });
    persistCurrentToolSettings(get());
  },

  setStartTaper: (startTaper) => {
    set({ startTaper: Math.min(1, Math.max(0, startTaper)) });
    persistCurrentToolSettings(get());
  },

  setEndTaper: (endTaper) => {
    set({ endTaper: Math.min(1, Math.max(0, endTaper)) });
    persistCurrentToolSettings(get());
  },

  setSizeDynamics: (patch) => {
    set((s) => {
      const next = { ...s.sizeDynamics, ...patch };
      return { sizeDynamics: next, pressureAffectsSize: next.penPressure };
    });
    persistCurrentToolSettings(get());
  },

  setOpacityDynamics: (patch) => {
    set((s) => {
      const next = { ...s.opacityDynamics, ...patch };
      return { opacityDynamics: next, pressureAffectsOpacity: next.penPressure };
    });
    persistCurrentToolSettings(get());
  },

  setDensityDynamics: (patch) => {
    set((s) => ({ densityDynamics: { ...s.densityDynamics, ...patch } }));
    persistCurrentToolSettings(get());
  },

  setPaintAmountDynamics: (patch) => {
    set((s) => ({ paintAmountDynamics: { ...s.paintAmountDynamics, ...patch } }));
    persistCurrentToolSettings(get());
  },

  toggleToolPropVisible: (propId) =>
    set((s) => ({
      visibleToolProps: s.visibleToolProps.includes(propId)
        ? s.visibleToolProps.filter((id) => id !== propId)
        : [...s.visibleToolProps, propId],
    })),

  setOilPaintAmount: (oilPaintAmount) => {
    set({ oilPaintAmount: Math.min(1, Math.max(0, oilPaintAmount)) });
    persistCurrentToolSettings(get());
  },

  setOilColorStretch: (oilColorStretch) => {
    set({ oilColorStretch: Math.min(1, Math.max(0, oilColorStretch)) });
    persistCurrentToolSettings(get());
  },

  setSubColorMix: (subColorMix) => {
    set({ subColorMix: Math.min(1, Math.max(0, subColorMix)) });
    persistCurrentToolSettings(get());
  },

  saveBrushPreset: (name) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const s = get();
    const validBrushes: BrushType[] = [
      'fountain',
      'pencil',
      'denseSketch',
      'soft',
      'oil',
      'highlighter',
      'dotted',
    ];
    const baseBrush: BrushType = validBrushes.includes(s.tool as BrushType)
      ? (s.tool as BrushType)
      : 'oil';
    const preset: SparkieBrushPreset = {
      id: `preset-${uid()}`,
      name: trimmed,
      baseBrush,
      size: s.brushSize,
      opacity: s.brushOpacity,
      density: s.brushDensity,
      hardness: s.brushHardness,
      textureGrain: s.brushTexture,
      paintAmount: s.oilPaintAmount,
      colorStretch: s.oilColorStretch,
      subColorMix: s.subColorMix,
      stabilization: s.stabilization,
      thickness: s.brushThickness,
      angle: s.brushAngle,
      followDirection: s.brushFollowDirection,
      spacing: s.brushSpacing,
      startTaper: s.startTaper,
      endTaper: s.endTaper,
      sizeDynamics: { ...s.sizeDynamics },
      opacityDynamics: { ...s.opacityDynamics },
      densityDynamics: { ...s.densityDynamics },
      paintAmountDynamics: { ...s.paintAmountDynamics },
    };
    set((cur) => ({
      savedBrushPresets: [...cur.savedBrushPresets, preset],
      activeBrushPresetId: preset.id,
    }));
    scheduleSave(get);
    void persistNow(get());
    get().showToast(`Saved preset "${trimmed}"`);
  },

  applyBrushPreset: (id) => {
    const preset = get().savedBrushPresets.find((p) => p.id === id);
    if (!preset) return;
    set({
      tool: preset.baseBrush,
      activeBrushPresetId: preset.id,
      brushSize: preset.size,
      brushOpacity: preset.opacity,
      brushDensity: preset.density,
      brushHardness: preset.hardness,
      brushTexture: preset.textureGrain,
      oilPaintAmount: preset.paintAmount,
      oilColorStretch: preset.colorStretch,
      subColorMix: preset.subColorMix,
      stabilization: preset.stabilization,
      brushThickness: preset.thickness ?? 1,
      brushAngle: preset.angle ?? 0,
      brushFollowDirection: preset.followDirection ?? true,
      brushSpacing: preset.spacing ?? 0.25,
      startTaper: preset.startTaper ?? 0.2,
      endTaper: preset.endTaper ?? 0.2,
      sizeDynamics: preset.sizeDynamics ?? { penPressure: true, velocity: false, minValue: 0.15 },
      opacityDynamics: preset.opacityDynamics ?? { penPressure: true, velocity: false, minValue: 0.25 },
      densityDynamics: preset.densityDynamics ?? { penPressure: false, velocity: false, minValue: 0.4 },
      paintAmountDynamics: preset.paintAmountDynamics ?? { penPressure: false, velocity: false, minValue: 0.35 },
    });
  },

  deleteBrushPreset: (id) => {
    set((s) => ({
      savedBrushPresets: s.savedBrushPresets.filter((p) => p.id !== id),
      activeBrushPresetId: s.activeBrushPresetId === id ? null : s.activeBrushPresetId,
    }));
    scheduleSave(get);
    void persistNow(get());
  },

  setActiveFramePresetId: (activeFramePresetId) => set({ activeFramePresetId }),

  saveFramePreset: (name, width, height) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const w = Math.max(80, Math.min(4000, Math.round(width)));
    const h = Math.max(80, Math.min(4000, Math.round(height)));
    const preset: FramePreset = {
      id: `frame-custom-${uid()}`,
      name: trimmed,
      width: w,
      height: h,
      aspectLabel: `${w}×${h}`,
      builtIn: false,
    };
    const next = [...get().customFramePresets, preset];
    persistCustomFramePresets(next);
    set({ customFramePresets: next, activeFramePresetId: preset.id });
    get().showToast(`Saved frame preset "${trimmed}" (${w}×${h})`);
  },

  deleteFramePreset: (id) => {
    const next = get().customFramePresets.filter((p) => p.id !== id);
    persistCustomFramePresets(next);
    set((s) => ({
      customFramePresets: next,
      activeFramePresetId:
        s.activeFramePresetId === id ? BUILT_IN_FRAME_PRESETS[0].id : s.activeFramePresetId,
    }));
  },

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
  setLiquifyMode: (liquifyMode) => set({ liquifyMode }),
  setLiquifySize: (liquifySize) => set({ liquifySize: Math.min(160, Math.max(12, Math.round(liquifySize))) }),
  setLiquifyStrength: (liquifyStrength) =>
    set({ liquifyStrength: Math.min(1, Math.max(0.05, liquifyStrength)) }),
  setLiquifyOpacity: (liquifyOpacity) =>
    set({ liquifyOpacity: Math.min(1, Math.max(0.1, liquifyOpacity)) }),
  toggleLiquifyUsePressure: () =>
    set((s) => ({ liquifyUsePressure: !s.liquifyUsePressure })),
  setLiquifyPressureCurve: (liquifyPressureCurve) => set({ liquifyPressureCurve }),
  setDottedShape: (dottedShape) => set({ dottedShape }),
  setDottedLength: (dottedLength) =>
    set({ dottedLength: Math.min(4, Math.max(1, dottedLength)) }),
  setDottedSpacing: (dottedSpacing) =>
    set({ dottedSpacing: Math.min(10, Math.max(0.5, dottedSpacing)) }),
  setDottedScatter: (dottedScatter) =>
    set({ dottedScatter: Math.min(1, Math.max(0, dottedScatter)) }),
  setDottedSizeJitter: (dottedSizeJitter) =>
    set({ dottedSizeJitter: Math.min(1, Math.max(0, dottedSizeJitter)) }),
  setDottedOpacityJitter: (dottedOpacityJitter) =>
    set({ dottedOpacityJitter: Math.min(1, Math.max(0, dottedOpacityJitter)) }),
  setBrushCursorStyle: (brushCursorStyle) => set({ brushCursorStyle }),
  toggleShowToolIconCursor: () =>
    set((s) => ({ showToolIconCursor: !s.showToolIconCursor })),
  setBucketTolerance: (bucketTolerance) =>
    set({ bucketTolerance: Math.min(100, Math.max(0, Math.round(bucketTolerance))) }),
  toggleBucketReferOtherLayers: () =>
    set((s) => ({ bucketReferOtherLayers: !s.bucketReferOtherLayers })),
  setBucketExpand: (bucketExpand) =>
    set({ bucketExpand: Math.min(2, Math.max(0, Math.round(bucketExpand))) }),
  setCutoutMode: (cutoutMode) => set({ cutoutMode }),
  setCutoutFeather: (cutoutFeather) =>
    set({ cutoutFeather: Math.min(8, Math.max(0, Math.round(cutoutFeather * 2) / 2)) }),
  setCutoutTolerance: (cutoutTolerance) =>
    set({ cutoutTolerance: Math.min(80, Math.max(4, Math.round(cutoutTolerance))) }),
  setCutoutStabilization: (cutoutStabilization) =>
    set({ cutoutStabilization: Math.min(100, Math.max(0, Math.round(cutoutStabilization))) }),
  setCutoutSmoothness: (cutoutSmoothness) =>
    set({ cutoutSmoothness: Math.min(100, Math.max(0, Math.round(cutoutSmoothness))) }),
  toggleCutoutStickerBorder: () =>
    set((s) => ({ cutoutStickerBorder: !s.cutoutStickerBorder })),
  setSymmetryAxis: (symmetryAxis) => {
    const s = get();
    if (symmetryAxis === 'off') {
      set({ symmetryAxis: 'off' });
      return;
    }
    const nextPos =
      s.symmetryPos ?? {
        x: Math.round(((typeof window !== 'undefined' ? window.innerWidth : 1200) / 2 - s.viewport.x) / s.viewport.zoom),
        y: Math.round(((typeof window !== 'undefined' ? window.innerHeight : 800) / 2 - s.viewport.y) / s.viewport.zoom),
      };
    set({ symmetryAxis, symmetryPos: nextPos });
    s.showToast(
      symmetryAxis === 'vertical'
        ? 'Vertical Symmetry Ruler ON (drag handle to move axis)'
        : 'Horizontal Symmetry Ruler ON (drag handle to move axis)'
    );
  },
  setSymmetryPos: (symmetryPos) => set({ symmetryPos }),
  toggleCanvasFlip: () => {
    const next = !get().canvasFlippedX;
    set({ canvasFlippedX: next });
    get().showToast(next ? 'Canvas Flipped Horizontally (F to restore)' : 'Canvas Unflipped');
  },
  setCanvasRotation: (deg) => {
    const normalized = ((deg % 360) + 360) % 360;
    const signed = normalized > 180 ? normalized - 360 : normalized;
    set({ canvasRotation: Math.round(signed * 10) / 10 });
  },
  resetCanvasRotation: () => {
    set({ canvasRotation: 0 });
    get().showToast('Canvas rotation reset to 0°');
  },
  commitLiquifyRegion: (cutRegion, stamp) => {
    get().pushHistory();
    const state = get();
    const stampId = `liq-stamp-${uid()}`;
    const stampStroke: StrokeItem = {
      id: stampId,
      layerId: state.activeLayerId,
      brush: 'pixelStamp',
      color: '#000000',
      size: 1,
      opacity: 1,
      points: [],
      stamp,
    };
    if (stamp.replaceRect) {
      // Atomic integer-pixel clear + replace in a single stroke (zero zoom seams!)
      set((s) => ({ strokes: [...s.strokes, stampStroke] }));
    } else {
      const cutStroke: StrokeItem = {
        id: `liq-cut-${uid()}`,
        layerId: state.activeLayerId,
        brush: 'lassoFill',
        color: '#000000',
        size: 1,
        opacity: 1,
        points: [],
        region: cutRegion,
        isEraser: true,
      };
      set((s) => ({ strokes: [...s.strokes, cutStroke, stampStroke] }));
    }
    scheduleSave(get);
    return stampId;
  },
  patchStrokeStampUrl: (strokeId, dataUrl) => {
    set((s) => ({
      strokes: s.strokes.map((st) =>
        st.id === strokeId && st.stamp ? { ...st, stamp: { ...st.stamp, dataUrl } } : st
      ),
    }));
  },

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

  setPressureCurve: (pressureCurve) => {
    set({ pressureCurve });
    scheduleSave(get);
  },

  togglePressureAffectsSize: () => {
    set((s) => ({ pressureAffectsSize: !s.pressureAffectsSize }));
    scheduleSave(get);
  },

  togglePressureAffectsOpacity: () => {
    set((s) => ({ pressureAffectsOpacity: !s.pressureAffectsOpacity }));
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

  toggleAutoHideTitleBar: () => {
    set((s) => ({ autoHideTitleBar: !s.autoHideTitleBar }));
    scheduleSave(get);
  },

  toggleSmoothZoom: () => {
    set((s) => ({ smoothZoom: !s.smoothZoom }));
    scheduleSave(get);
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
    const s = get();
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (const it of s.items) {
      if (it.visible === false) continue;
      if (typeof it.x === 'number' && typeof it.y === 'number') {
        minX = Math.min(minX, it.x);
        minY = Math.min(minY, it.y);
        maxX = Math.max(maxX, it.x + (it.width || 0));
        maxY = Math.max(maxY, it.y + (it.height || 0));
      }
    }

    for (const st of s.strokes) {
      if (st.isEraser) continue;
      if (st.stamp) {
        minX = Math.min(minX, st.stamp.x);
        minY = Math.min(minY, st.stamp.y);
        maxX = Math.max(maxX, st.stamp.x + st.stamp.width);
        maxY = Math.max(maxY, st.stamp.y + st.stamp.height);
      } else if (Array.isArray(st.points)) {
        const pad = (st.size || 4) * 0.5;
        for (let i = 0; i < st.points.length; i += 2) {
          const pt = st.points[i];
          if (!pt) continue;
          minX = Math.min(minX, pt[0] - pad);
          minY = Math.min(minY, pt[1] - pad);
          maxX = Math.max(maxX, pt[0] + pad);
          maxY = Math.max(maxY, pt[1] + pad);
        }
      }
    }

    if (!isFinite(minX) || !isFinite(minY) || !isFinite(maxX) || !isFinite(maxY)) {
      set({ viewport: { x: 0, y: 0, zoom: 1 } });
      scheduleSave(get);
      return;
    }

    const screenW = typeof window !== 'undefined' ? window.innerWidth : 1200;
    const screenH = typeof window !== 'undefined' ? window.innerHeight : 800;
    const contentW = Math.max(40, maxX - minX);
    const contentH = Math.max(40, maxY - minY);
    const margin = 96;
    const fitZoom = Math.min(
      1,
      (screenW - margin * 2) / contentW,
      (screenH - margin * 2) / contentH
    );
    const nextZoom = Math.max(0.2, Math.min(1.5, fitZoom));
    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;

    set({
      viewport: {
        zoom: nextZoom,
        x: Math.round(screenW / 2 - centerX * nextZoom),
        y: Math.round(screenH / 2 - centerY * nextZoom),
      },
    });
    scheduleSave(get);
  },

  selectItem: (id) =>
    set((s) => ({
      selectedIds: id ? [id] : [],
      selectedLayerKeys: id ? [nodeKey('item', id)] : [nodeKey('layer', s.activeLayerId)],
    })),

  toggleSelectItem: (id) =>
    set((s) => {
      const next = s.selectedIds.includes(id)
        ? s.selectedIds.filter((sid) => sid !== id)
        : [...s.selectedIds, id];
      return {
        selectedIds: next,
        selectedLayerKeys:
          next.length > 0 ? next.map((sid) => nodeKey('item', sid)) : [nodeKey('layer', s.activeLayerId)],
      };
    }),

  setSelectedIds: (selectedIds) =>
    set((s) => ({
      selectedIds,
      selectedLayerKeys:
        selectedIds.length > 0
          ? selectedIds.map((sid) => nodeKey('item', sid))
          : [nodeKey('layer', s.activeLayerId)],
    })),

  selectAll: () =>
    set((s) => ({
      selectedIds: s.items.map((item) => item.id),
      selectedLayerKeys: s.items.map((item) => nodeKey('item', item.id)),
    })),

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

  setLoadingMessage: (loadingMessage) => set({ loadingMessage }),

  addImage: (src, name, x, y, width, height, extra) => {
    get().pushHistory();
    const s0 = get();
    const { folders: nextFolders, parentId } = ensureBoardItemsFolder(s0.folders, s0.layers, s0.items);
    const order = getNextOrderInParent(s0.layers, nextFolders, s0.items, parentId);
    const maxZ = s0.items.reduce((acc, item) => Math.max(acc, item.zIndex), 0);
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
      parentId,
      order,
      flippedX: false,
      opacity: 1,
      showDetails: false,
      ...extra,
    };
    markFreshItem(newItem.id);
    set((s) => ({
      folders: nextFolders,
      items: [...s.items, newItem],
      selectedIds: [newItem.id],
      selectedLayerKeys: [nodeKey('item', newItem.id)],
      tool: 'select',
    }));
    scheduleSave(get);
  },

  addNote: (x, y) => {
    get().pushHistory();
    const s0 = get();
    const { folders: nextFolders, parentId } = ensureBoardItemsFolder(s0.folders, s0.layers, s0.items);
    const order = getNextOrderInParent(s0.layers, nextFolders, s0.items, parentId);
    const maxZ = s0.items.reduce((acc, item) => Math.max(acc, item.zIndex), 0);
    const noteColors = ['#FFF0F5', '#FFF9DE', '#ECF9F1', '#F3EEFC'];
    const bgColor = noteColors[s0.items.length % noteColors.length];
    const newItem: NoteItem = {
      id: uid(),
      type: 'note',
      x,
      y,
      width: 248,
      height: 184,
      zIndex: maxZ + 1,
      parentId,
      order,
      opacity: 1,
      title: 'Studio Note',
      content: '',
      bgColor,
    };
    markFreshItem(newItem.id);
    set((s) => ({
      folders: nextFolders,
      items: [...s.items, newItem],
      selectedIds: [newItem.id],
      selectedLayerKeys: [nodeKey('item', newItem.id)],
      tool: 'select',
    }));
    scheduleSave(get);
  },

  addText: (x, y) => {
    get().pushHistory();
    const s0 = get();
    const { folders: nextFolders, parentId } = ensureBoardItemsFolder(s0.folders, s0.layers, s0.items);
    const order = getNextOrderInParent(s0.layers, nextFolders, s0.items, parentId);
    const maxZ = s0.items.reduce((acc, item) => Math.max(acc, item.zIndex), 0);
    const newItem: TextItem = {
      id: uid(),
      type: 'text',
      x,
      y,
      width: 220,
      height: 54,
      zIndex: maxZ + 1,
      parentId,
      order,
      opacity: 1,
      content: '',
      fontSize: 20,
      color: s0.theme === 'midnight' ? '#F3F3F6' : '#3D2530',
      bold: false,
    };
    markFreshItem(newItem.id);
    set((s) => ({
      folders: nextFolders,
      items: [...s.items, newItem],
      selectedIds: [newItem.id],
      selectedLayerKeys: [nodeKey('item', newItem.id)],
      tool: 'select',
    }));
    scheduleSave(get);
  },

  addPalette: (x, y) => {
    get().pushHistory();
    const s0 = get();
    const { folders: nextFolders, parentId } = ensureBoardItemsFolder(s0.folders, s0.layers, s0.items);
    const order = getNextOrderInParent(s0.layers, nextFolders, s0.items, parentId);
    const maxZ = s0.items.reduce((acc, item) => Math.max(acc, item.zIndex), 0);
    const newItem: PaletteItem = {
      id: uid(),
      type: 'palette',
      x,
      y,
      width: 244,
      height: 260,
      zIndex: maxZ + 1,
      parentId,
      order,
      opacity: 1,
      title: 'New Palette',
      swatches: [
        { id: uid(), hex: '#F9B4C9', label: 'Blush' },
        { id: uid(), hex: '#F4A261', label: 'Peach' },
        { id: uid(), hex: '#6D9DC5', label: 'Sky' },
      ],
    };
    markFreshItem(newItem.id);
    set((s) => ({
      folders: nextFolders,
      items: [...s.items, newItem],
      selectedIds: [newItem.id],
      selectedLayerKeys: [nodeKey('item', newItem.id)],
      tool: 'select',
    }));
    scheduleSave(get);
  },

  addPaletteWithSwatches: (x, y, title, swatches) => {
    get().pushHistory();
    const s0 = get();
    const { folders: nextFolders, parentId } = ensureBoardItemsFolder(s0.folders, s0.layers, s0.items);
    const order = getNextOrderInParent(s0.layers, nextFolders, s0.items, parentId);
    const maxZ = s0.items.reduce((acc, item) => Math.max(acc, item.zIndex), 0);
    const newItem: PaletteItem = {
      id: uid(),
      type: 'palette',
      x,
      y,
      width: 244,
      height: Math.max(220, 114 + swatches.length * 46),
      zIndex: maxZ + 1,
      parentId,
      order,
      opacity: 1,
      title: title || 'Extracted Palette',
      swatches: swatches.map((sw) => ({ id: uid(), hex: sw.hex.toUpperCase(), label: sw.label })),
    };
    markFreshItem(newItem.id);
    set((s) => ({
      folders: nextFolders,
      items: [...s.items, newItem],
      selectedIds: [newItem.id],
      selectedLayerKeys: [nodeKey('item', newItem.id)],
      tool: 'select',
    }));
    scheduleSave(get);
  },

  addFrame: (x, y, presetOverride, customSize) => {
    get().pushHistory();
    const s0 = get();
    const allPresets = [...BUILT_IN_FRAME_PRESETS, ...s0.customFramePresets];
    const preset =
      presetOverride ??
      allPresets.find((p) => p.id === s0.activeFramePresetId) ??
      BUILT_IN_FRAME_PRESETS[0];
    const width = customSize ? Math.max(40, Math.round(customSize.width)) : preset.width;
    const height = customSize ? Math.max(40, Math.round(customSize.height)) : preset.height;
    const frameX = customSize?.topLeft ? Math.round(x) : Math.round(x - width / 2);
    const frameY = customSize?.topLeft ? Math.round(y) : Math.round(y - height / 2);
    const parentId = null;
    const order = getNextOrderInParent(s0.layers, s0.folders, s0.items, parentId);
    const frameCount = s0.items.filter((i) => i.type === 'frame').length + 1;
    // Place frames at root level in the Layers panel so board items & sketch layers nest cleanly inside!
    const minItemZ = s0.items.reduce((acc, item) => Math.min(acc, item.zIndex), 1);
    const newItem: FrameItem = {
      id: uid(),
      type: 'frame',
      x: frameX,
      y: frameY,
      width,
      height,
      zIndex: Math.max(0, minItemZ - 1),
      parentId,
      order,
      opacity: 1,
      title: customSize ? `Frame ${frameCount}` : `${preset.name} ${frameCount}`,
      bgColor: '#FFFFFF',
      guide: 'none',
      presetId: customSize ? undefined : preset.id,
      collapsed: false,
    };
    markFreshItem(newItem.id);
    set((s) => ({
      items: [...s.items, newItem],
      selectedIds: [newItem.id],
      selectedLayerKeys: [nodeKey('item', newItem.id)],
      tool: 'select',
    }));
    scheduleSave(get);
    get().showToast(`Added "${newItem.title}" (${width}×${height})`);
  },

  addSwatchCard: (hex, label, x, y) => {
    get().pushHistory();
    const s0 = get();
    const { folders: nextFolders, parentId } = ensureBoardItemsFolder(s0.folders, s0.layers, s0.items);
    const order = getNextOrderInParent(s0.layers, nextFolders, s0.items, parentId);
    const maxZ = s0.items.reduce((acc, item) => Math.max(acc, item.zIndex), 0);
    const newItem: SwatchItem = {
      id: uid(),
      type: 'swatch',
      x,
      y,
      width: 126,
      height: 164,
      zIndex: maxZ + 1,
      parentId,
      order,
      opacity: 1,
      hex: hex.toUpperCase(),
      label: label || hex.toUpperCase(),
    };
    markFreshItem(newItem.id);
    set((s) => ({
      folders: nextFolders,
      items: [...s.items, newItem],
      selectedIds: [newItem.id],
      selectedLayerKeys: [nodeKey('item', newItem.id)],
      tool: 'select',
    }));
    scheduleSave(get);
  },

  setDockTargetPaletteId: (dockTargetPaletteId, insertIndex = null, pullState = null) =>
    set({
      dockTargetPaletteId,
      dockInsertIndex: dockTargetPaletteId ? insertIndex : null,
      dockPullState: dockTargetPaletteId ? pullState : null,
    }),

  dockSwatchIntoPalette: (swatchId, paletteId, insertIndex = null) => {
    const state = get();
    const swatch = state.items.find(
      (it): it is SwatchItem => it.id === swatchId && it.type === 'swatch'
    );
    const palette = state.items.find(
      (it): it is PaletteItem => it.id === paletteId && it.type === 'palette'
    );
    if (!swatch || !palette) return;

    state.pushHistory();
    const dockedSwatch = { id: uid(), hex: swatch.hex, label: swatch.label || 'Color' };
    markFreshItem(dockedSwatch.id);
    const nextSwatches = [...palette.swatches];
    if (insertIndex !== null && insertIndex >= 0 && insertIndex <= nextSwatches.length) {
      nextSwatches.splice(insertIndex, 0, dockedSwatch);
    } else {
      nextSwatches.push(dockedSwatch);
    }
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
      dockInsertIndex: null,
      dockPullState: null,
    }));
    scheduleSave(get);
    get().showToast(`Docked ${swatch.label || swatch.hex} into ${palette.title}`);
  },

  updateItem: (id, patch) => {
    set((s) => {
      const target = s.items.find((it) => it.id === id);
      const dx =
        target && target.type === 'frame' && typeof patch.x === 'number' ? patch.x - target.x : 0;
      const dy =
        target && target.type === 'frame' && typeof patch.y === 'number' ? patch.y - target.y : 0;

      const nextItems = s.items.map((item) =>
        item.id === id ? ({ ...item, ...patch } as CanvasItem) : item
      );

      if (dx === 0 && dy === 0) {
        return { items: nextItems };
      }

      // Collect all descendant container IDs inside this Frame (the Frame itself + any nested folders)
      const descendantContainers = new Set<string>([id]);
      let added = true;
      while (added) {
        added = false;
        for (const f of s.folders) {
          if (f.parentId && descendantContainers.has(f.parentId) && !descendantContainers.has(f.id)) {
            descendantContainers.add(f.id);
            added = true;
          }
        }
      }

      // Move child board items nested inside this Frame along with it!
      const movedItems = nextItems.map((it) => {
        if (it.id === id) return it;
        if (it.parentId && descendantContainers.has(it.parentId)) {
          return { ...it, x: it.x + dx, y: it.y + dy } as CanvasItem;
        }
        return it;
      });

      // Move all strokes belonging to sketch layers nested inside this Frame along with the Frame!
      const frameLayerIds = new Set(
        s.layers
          .filter(
            (l) => l.frameId === id || (l.parentId && descendantContainers.has(l.parentId))
          )
          .map((l) => l.id)
      );
      if (frameLayerIds.size === 0) {
        return { items: movedItems };
      }

      const nextStrokes = s.strokes.map((st) => {
        if (!frameLayerIds.has(st.layerId ?? 'layer-1')) return st;
        return {
          ...st,
          points: st.points.map(([px, py, pr]) => [px + dx, py + dy, pr] as [number, number, number]),
          stamp: st.stamp ? { ...st.stamp, x: st.stamp.x + dx, y: st.stamp.y + dy } : undefined,
        };
      });

      return { items: movedItems, strokes: nextStrokes };
    });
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
    if (get().deletingIds.includes(id)) return;
    get().pushHistory();
    set((s) => ({
      deletingIds: [...s.deletingIds, id],
      selectedIds: s.selectedIds.filter((sid) => sid !== id),
    }));
    setTimeout(() => {
      set((s) => ({
        items: s.items.filter((item) => item.id !== id),
        deletingIds: s.deletingIds.filter((did) => did !== id),
      }));
      scheduleSave(get);
    }, 170);
  },

  deleteSelected: () => {
    const ids = get().selectedIds.filter((id) => !get().deletingIds.includes(id));
    if (ids.length === 0) return;
    get().pushHistory();
    set((s) => ({
      deletingIds: [...s.deletingIds, ...ids],
      selectedIds: [],
    }));
    setTimeout(() => {
      set((s) => ({
        items: s.items.filter((item) => !ids.includes(item.id)),
        deletingIds: s.deletingIds.filter((did) => !ids.includes(did)),
      }));
      scheduleSave(get);
    }, 170);
  },

  bringToFront: (id) => {
    const maxZ = get().items.reduce((acc, item) => Math.max(acc, item.zIndex), 0);
    set((s) => ({
      items: s.items.map((item) => (item.id === id ? { ...item, zIndex: maxZ + 1 } : item)),
    }));
  },

  setBrowserSplit: (isBrowserSplit) => set({ isBrowserSplit }),
  toggleBrowserSplit: () =>
    set((s) => ({
      isBrowserSplit: !s.isBrowserSplit,
      activeTab: 'canvas',
      browserIsHibernated: false,
    })),
  setBrowserSplitRatio: (browserSplitRatio) =>
    set({ browserSplitRatio: Math.max(0.18, Math.min(0.82, browserSplitRatio)) }),
  setBrowserIsHibernated: (browserIsHibernated) => set({ browserIsHibernated }),
  addBoardTab: (name) => {
    void get().createNewBoard(name || undefined, null);
  },
  addViewTabOfCurrentCanvas: () => {
    const s = get();
    const viewCount =
      s.boardTabs.filter((t) => (t.boardId ?? t.id) === s.boardId).length + 1;
    const newTabId = `view-${uid()}`;
    const newTab: BoardTab = {
      id: newTabId,
      boardId: s.boardId,
      name: `${s.boardName} (View ${viewCount})`,
      isViewClone: true,
      savedViewport: { ...s.viewport },
    };
    set((curr) => ({
      boardTabs: [
        ...curr.boardTabs.map((t) =>
          t.id === curr.activeBoardTabId ? { ...t, savedViewport: { ...curr.viewport } } : t
        ),
        newTab,
      ],
      activeBoardTabId: newTabId,
      activeTab: 'canvas',
    }));
    get().showToast(`Opened new view of "${s.boardName}"`);
  },
  closeBoardTab: (id) => {
    const s = get();
    const tabs = s.boardTabs;
    if (tabs.length <= 1) return;
    const nextTabs = tabs.filter((t) => t.id !== id);
    let nextActive = s.activeBoardTabId;
    const wasActive = nextActive === id;
    if (wasActive) {
      nextActive = nextTabs[nextTabs.length - 1].id;
    }
    set({ boardTabs: nextTabs });
    if (wasActive) {
      get().setActiveBoardTabId(nextActive);
    }
  },
  setActiveBoardTabId: (targetTabId) => {
    const s = get();
    const tab = s.boardTabs.find((t) => t.id === targetTabId);
    if (!tab) return;

    // Save current tab's viewport before switching
    const updatedTabs = s.boardTabs.map((t) =>
      t.id === s.activeBoardTabId ? { ...t, savedViewport: { ...s.viewport } } : t
    );

    const targetBoardId = tab.boardId ?? tab.id;
    if (targetBoardId !== s.boardId) {
      set({ boardTabs: updatedTabs, activeBoardTabId: targetTabId, activeTab: 'canvas' });
      void get().loadBoardById(targetBoardId);
    } else {
      set({
        boardTabs: updatedTabs,
        activeBoardTabId: targetTabId,
        activeTab: 'canvas',
        viewport: tab.savedViewport ? { ...tab.savedViewport } : s.viewport,
      });
    }
  },
  renameBoardTab: (id, name) => {
    const trimmed = name.trim() || 'Untitled Board';
    const s = get();
    const target = s.boardTabs.find((t) => t.id === id);
    set((curr) => ({
      boardTabs: curr.boardTabs.map((t) => (t.id === id ? { ...t, name: trimmed } : t)),
      boardName:
        curr.activeBoardTabId === id && !target?.isViewClone ? trimmed : curr.boardName,
    }));
    if (target && !target.isViewClone) {
      const targetBoardId = target.boardId ?? target.id;
      void get().renameBoardById(targetBoardId, trimmed);
    }
  },

  setActiveTab: (activeTab) => set({ activeTab }),
  toggleLayersPanel: () => set((s) => ({ layersPanelOpen: !s.layersPanelOpen })),
  setSelectedLayerKeys: (selectedLayerKeys) => set({ selectedLayerKeys }),

  addLayer: () => {
    const state = get();
    state.pushHistory();
    const order = getNextOrderInParent(state.layers, state.folders, state.items, null);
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
      parentId: null,
      order,
    };
    set((s) => ({
      layers: [...s.layers, newLayer],
      activeLayerId: newLayer.id,
      selectedLayerKeys: [nodeKey('layer', newLayer.id)],
    }));
    scheduleSave(get);
  },

  addLayerToFrame: (frameId) => {
    const state = get();
    const frame = state.items.find((it) => it.id === frameId && it.type === 'frame');
    if (!frame || frame.type !== 'frame') return null;
    state.pushHistory();
    const existingCount = state.layers.filter(
      (l) => l.frameId === frameId || l.parentId === frameId
    ).length;
    const order = getNextOrderInParent(state.layers, state.folders, state.items, frameId);
    const maxZ = Math.max(
      frame.zIndex ?? 0,
      ...state.items.map((i) => i.zIndex),
      ...state.layers.map((l) => l.zIndex)
    );
    const newLayer: Layer = {
      id: `layer-${uid()}`,
      name: `Sketch Layer ${existingCount + 1}`,
      visible: true,
      opacity: 1,
      zIndex: maxZ + 1,
      parentId: frameId,
      order,
      frameId,
    };
    set((s) => ({
      items: s.items.map((it) =>
        it.id === frameId && it.type === 'frame' ? { ...it, collapsed: false } : it
      ),
      layers: [...s.layers, newLayer],
      activeLayerId: newLayer.id,
      selectedLayerKeys: [nodeKey('layer', newLayer.id)],
    }));
    scheduleSave(get);
    get().showToast(`Added sketch layer inside "${frame.title}" ✦`);
    return newLayer.id;
  },

  ensureFrameSketchLayer: (frameId) => {
    const state = get();
    const frame = state.items.find((it) => it.id === frameId && it.type === 'frame');
    if (!frame || frame.type !== 'frame') return null;
    const frameLayers = state.layers
      .filter((l) => l.frameId === frameId || l.parentId === frameId)
      .sort((a, b) => (b.order ?? b.zIndex ?? 0) - (a.order ?? a.zIndex ?? 0));
    if (frameLayers.length > 0) {
      const topLayer = frameLayers[0];
      if (state.activeLayerId !== topLayer.id) {
        set({
          activeLayerId: topLayer.id,
          items: state.items.map((it) =>
            it.id === frameId && it.type === 'frame' ? { ...it, collapsed: false } : it
          ),
        });
      }
      return topLayer.id;
    }
    return get().addLayerToFrame(frameId);
  },

  toggleFrameCollapsed: (id) => {
    set((s) => ({
      items: s.items.map((it) =>
        it.id === id && it.type === 'frame' ? { ...it, collapsed: !it.collapsed } : it
      ),
    }));
    scheduleSave(get);
  },

  clearActiveLayer: () => {
    const state = get();
    const targetId = state.activeLayerId || state.layers[0]?.id || 'layer-1';
    const layer = state.layers.find((l) => l.id === targetId);
    if (layer?.locked) {
      state.showToast('Active layer is locked');
      return;
    }
    const fallbackId = state.layers[0]?.id ?? 'layer-1';
    const hasStrokes = state.strokes.some((st) => (st.layerId ?? fallbackId) === targetId);
    if (!hasStrokes) return;
    state.pushHistory();
    set((s) => ({
      strokes: s.strokes.filter((st) => (st.layerId ?? fallbackId) !== targetId),
    }));
    scheduleSave(get);
    state.showToast(`Cleared "${layer?.name ?? 'Active Layer'}" (Ctrl+Z to undo)`);
  },

  setLayerBlendMode: (id, blendMode) => {
    set((s) => ({
      layers: s.layers.map((l) => (l.id === id ? { ...l, blendMode } : l)),
    }));
    scheduleSave(get);
  },

  toggleLayerAlphaLock: (id) => {
    const cur = get().layers.find((l) => l.id === id);
    const next = !cur?.alphaLock;
    set((s) => ({
      layers: s.layers.map((l) => (l.id === id ? { ...l, alphaLock: next } : l)),
    }));
    scheduleSave(get);
    get().showToast(next ? 'Alpha Lock ON (paint stays inside strokes)' : 'Alpha Lock OFF');
  },

  toggleLayerClipBelow: (id) => {
    const cur = get().layers.find((l) => l.id === id);
    const next = !cur?.clippedToBelow;
    set((s) => ({
      layers: s.layers.map((l) => (l.id === id ? { ...l, clippedToBelow: next } : l)),
    }));
    scheduleSave(get);
    get().showToast(next ? 'Clipped to Layer Below ✦' : 'Unclipped layer');
  },

  deleteLayer: (id) => {
    const layers = get().layers;
    if (layers.length <= 1) return;
    get().pushHistory();
    const nextLayers = layers.filter((l) => l.id !== id);
    const nextActive = get().activeLayerId === id ? nextLayers[nextLayers.length - 1].id : get().activeLayerId;
    set((s) => ({
      layers: nextLayers,
      activeLayerId: nextActive,
      selectedLayerKeys: s.selectedLayerKeys.filter((k) => k !== nodeKey('layer', id)),
      strokes: s.strokes.filter((st) => (st.layerId ?? 'layer-1') !== id),
    }));
    scheduleSave(get);
  },

  setActiveLayer: (activeLayerId) =>
    set({
      activeLayerId,
      selectedLayerKeys: [nodeKey('layer', activeLayerId)],
    }),

  toggleLayerVisibility: (id) => {
    set((s) => ({
      layers: s.layers.map((l) => (l.id === id ? { ...l, visible: !l.visible } : l)),
    }));
    scheduleSave(get);
  },

  toggleLayerLock: (id) => {
    set((s) => ({
      layers: s.layers.map((l) => (l.id === id ? { ...l, locked: !l.locked } : l)),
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
    const targetParent =
      kind === 'folder'
        ? (state.folders.find((f) => f.id === id)?.parentId ?? null)
        : kind === 'layer'
          ? (state.layers.find((l) => l.id === id)?.parentId ?? null)
          : (state.items.find((i) => i.id === id)?.parentId ?? null);

    // Collect all siblings inside the same parent (folder/frame/root), sorted bottom-to-top (lowest order first)
    type Sib = { kind: 'folder' | 'layer' | 'item'; id: string; order: number };
    const siblings: Sib[] = [
      ...state.folders
        .filter((f) => (f.parentId ?? null) === targetParent)
        .map((f) => ({ kind: 'folder' as const, id: f.id, order: f.order ?? 0 })),
      ...state.layers
        .filter((l) => (l.parentId ?? null) === targetParent)
        .map((l) => ({ kind: 'layer' as const, id: l.id, order: l.order ?? l.zIndex ?? 0 })),
      ...state.items
        .filter((i) => (i.parentId ?? null) === targetParent)
        .map((i) => ({ kind: 'item' as const, id: i.id, order: i.order ?? i.zIndex ?? 0 })),
    ].sort((a, b) => a.order - b.order);

    const idx = siblings.findIndex((e) => e.kind === kind && e.id === id);
    if (idx === -1) return;

    const [entry] = siblings.splice(idx, 1);
    if (action === 'top') siblings.push(entry);
    else if (action === 'bottom') siblings.unshift(entry);
    else if (action === 'up') siblings.splice(Math.min(siblings.length, idx + 1), 0, entry);
    else siblings.splice(Math.max(0, idx - 1), 0, entry);

    const orderMap = new Map<string, number>();
    siblings.forEach((e, i) => orderMap.set(`${e.kind}:${e.id}`, i + 1));

    const nextFolders = state.folders.map((f) => ({
      ...f,
      order: orderMap.get(`folder:${f.id}`) ?? f.order,
    }));
    const nextLayers = state.layers.map((l) => ({
      ...l,
      order: orderMap.get(`layer:${l.id}`) ?? l.order,
    }));
    const nextItems = state.items.map((it) => ({
      ...it,
      order: orderMap.get(`item:${it.id}`) ?? it.order,
    }));

    const flat = buildFlattenedLayerTree(nextLayers, nextFolders, nextItems, false);
    const zMap = new Map<string, number>();
    for (const row of flat) zMap.set(`${row.kind}:${row.id}`, row.effectiveZ);

    set({
      folders: nextFolders,
      layers: nextLayers.map((l) => ({ ...l, zIndex: zMap.get(`layer:${l.id}`) ?? l.zIndex })),
      items: nextItems.map((it) => ({ ...it, zIndex: zMap.get(`item:${it.id}`) ?? it.zIndex })),
    });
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

  toggleItemLock: (id) => {
    set((s) => ({
      items: s.items.map((it) => (it.id === id ? ({ ...it, locked: !it.locked } as CanvasItem) : it)),
    }));
    scheduleSave(get);
  },

  setItemOpacity: (id, opacity) => {
    const clamped = Math.min(1, Math.max(0, opacity));
    set((s) => ({
      items: s.items.map((it) => (it.id === id ? ({ ...it, opacity: clamped } as CanvasItem) : it)),
    }));
    scheduleSave(get);
  },

  renameItem: (id, name) => {
    set((s) => ({
      items: s.items.map((it) => {
        if (it.id !== id) return it;
        if (it.type === 'image') return { ...it, name };
        if (it.type === 'note' || it.type === 'palette' || it.type === 'frame') return { ...it, title: name };
        if (it.type === 'swatch') return { ...it, label: name };
        if (it.type === 'text') return { ...it, content: name };
        return it;
      }),
    }));
    scheduleSave(get);
  },

  addFolder: (name, parentId = null) => {
    const state = get();
    state.pushHistory();
    const order = getNextOrderInParent(state.layers, state.folders, state.items, parentId);
    const folder: LayerFolder = {
      id: `folder-${uid()}`,
      name: name ?? `Folder ${state.folders.length + 1}`,
      visible: true,
      opacity: 1,
      collapsed: false,
      parentId,
      order,
    };
    set((s) => ({
      folders: [...s.folders, folder],
      selectedLayerKeys: [nodeKey('folder', folder.id)],
    }));
    scheduleSave(get);
  },

  deleteFolder: (id) => {
    const state = get();
    // Collect folder + all nested descendant folder IDs
    const toRemoveFolders = new Set<string>([id]);
    let added = true;
    while (added) {
      added = false;
      for (const f of state.folders) {
        if (f.parentId && toRemoveFolders.has(f.parentId) && !toRemoveFolders.has(f.id)) {
          toRemoveFolders.add(f.id);
          added = true;
        }
      }
    }

    // Never delete ALL sketch layers; keep at least one at root if needed
    const remainingLayers = state.layers.filter(
      (l) => !l.parentId || !toRemoveFolders.has(l.parentId)
    );
    const layersToRemove = new Set(
      state.layers
        .filter((l) => l.parentId && toRemoveFolders.has(l.parentId))
        .map((l) => l.id)
    );
    if (remainingLayers.length === 0 && state.layers.length > 0) {
      // Rescue the first sketch layer to root
      const rescued = state.layers[0];
      layersToRemove.delete(rescued.id);
      remainingLayers.push({ ...rescued, parentId: null });
    }

    state.pushHistory();
    const nextFolders = state.folders.filter((f) => !toRemoveFolders.has(f.id));
    const nextItems = state.items.filter((it) => !it.parentId || !toRemoveFolders.has(it.parentId));
    const nextStrokes = state.strokes.filter(
      (st) => !layersToRemove.has(st.layerId ?? 'layer-1')
    );
    const nextActive = remainingLayers.some((l) => l.id === state.activeLayerId)
      ? state.activeLayerId
      : remainingLayers[remainingLayers.length - 1]?.id ?? 'layer-1';

    set({
      folders: nextFolders,
      layers: remainingLayers,
      items: nextItems,
      strokes: nextStrokes,
      activeLayerId: nextActive,
      selectedIds: state.selectedIds.filter((sid) => nextItems.some((it) => it.id === sid)),
      selectedLayerKeys: [nodeKey('layer', nextActive)],
    });
    scheduleSave(get);
  },

  ungroupFolder: (id) => {
    const state = get();
    const folder = state.folders.find((f) => f.id === id);
    if (!folder) return;
    state.pushHistory();
    const targetParent = folder.parentId ?? null;
    set((s) => ({
      folders: s.folders
        .filter((f) => f.id !== id)
        .map((f) => (f.parentId === id ? { ...f, parentId: targetParent } : f)),
      layers: s.layers.map((l) => (l.parentId === id ? { ...l, parentId: targetParent } : l)),
      items: s.items.map((it) => (it.parentId === id ? { ...it, parentId: targetParent } : it)),
      selectedLayerKeys: s.selectedLayerKeys.filter((k) => k !== nodeKey('folder', id)),
    }));
    scheduleSave(get);
    get().showToast(`Ungrouped "${folder.name}"`);
  },

  renameFolder: (id, name) => {
    set((s) => ({
      folders: s.folders.map((f) => (f.id === id ? { ...f, name } : f)),
    }));
    scheduleSave(get);
  },

  toggleFolderCollapsed: (id) => {
    set((s) => ({
      folders: s.folders.map((f) => (f.id === id ? { ...f, collapsed: !f.collapsed } : f)),
    }));
    scheduleSave(get);
  },

  toggleFolderVisibility: (id) => {
    set((s) => ({
      folders: s.folders.map((f) => (f.id === id ? { ...f, visible: !f.visible } : f)),
    }));
    scheduleSave(get);
  },

  toggleFolderLock: (id) => {
    set((s) => ({
      folders: s.folders.map((f) => (f.id === id ? { ...f, locked: !f.locked } : f)),
    }));
    scheduleSave(get);
  },

  setFolderOpacity: (id, opacity) => {
    const clamped = Math.min(1, Math.max(0, opacity));
    set((s) => ({
      folders: s.folders.map((f) => (f.id === id ? { ...f, opacity: clamped } : f)),
    }));
    scheduleSave(get);
  },

  moveTreeNodes: (dragNodes, target, position) => {
    const state = get();
    state.pushHistory();
    const result = moveNodesInTree(
      state.layers,
      state.folders,
      state.items,
      dragNodes,
      target,
      position
    );
    set({
      layers: result.layers,
      folders: result.folders,
      items: result.items,
    });
    scheduleSave(get);
  },

  groupNodesInFolder: (nodes) => {
    if (nodes.length === 0) return;
    const state = get();
    state.pushHistory();

    // Determine common parent from first node
    const first = nodes[0];
    let parentId: string | null = null;
    if (first.kind === 'folder') {
      parentId = state.folders.find((f) => f.id === first.id)?.parentId ?? null;
    } else if (first.kind === 'layer') {
      parentId = state.layers.find((l) => l.id === first.id)?.parentId ?? null;
    } else {
      parentId = state.items.find((i) => i.id === first.id)?.parentId ?? null;
    }

    const order = getNextOrderInParent(state.layers, state.folders, state.items, parentId);
    const newFolder: LayerFolder = {
      id: `folder-${uid()}`,
      name: `Folder ${state.folders.length + 1}`,
      visible: true,
      opacity: 1,
      collapsed: false,
      parentId,
      order,
    };

    const withFolder = [...state.folders, newFolder];
    const result = moveNodesInTree(
      state.layers,
      withFolder,
      state.items,
      nodes,
      { kind: 'folder', id: newFolder.id },
      'inside'
    );

    set({
      folders: result.folders,
      layers: result.layers,
      items: result.items,
      selectedLayerKeys: [nodeKey('folder', newFolder.id)],
    });
    scheduleSave(get);
    get().showToast(`Grouped into ${newFolder.name}`);
  },

  duplicateLayerNode: (kind, id) => {
    const state = get();
    state.pushHistory();
    if (kind === 'layer') {
      const orig = state.layers.find((l) => l.id === id);
      if (!orig) return;
      const newId = `layer-${uid()}`;
      const copy: Layer = {
        ...orig,
        id: newId,
        name: `${orig.name} copy`,
        order: (orig.order ?? orig.zIndex ?? 1) + 0.5,
      };
      const copiedStrokes = state.strokes
        .filter((st) => (st.layerId ?? 'layer-1') === id)
        .map((st) => ({ ...st, id: uid(), layerId: newId }));
      set((s) => ({
        layers: [...s.layers, copy],
        strokes: [...s.strokes, ...copiedStrokes],
        activeLayerId: newId,
        selectedLayerKeys: [nodeKey('layer', newId)],
      }));
      scheduleSave(get);
    } else if (kind === 'item') {
      const orig = state.items.find((it) => it.id === id);
      if (!orig) return;
      const newId = uid();
      const copy = {
        ...orig,
        id: newId,
        x: orig.x + 24,
        y: orig.y + 24,
        order: (orig.order ?? orig.zIndex ?? 1) + 0.5,
      } as CanvasItem;
      set((s) => ({
        items: [...s.items, copy],
        selectedIds: [newId],
        selectedLayerKeys: [nodeKey('item', newId)],
      }));
      scheduleSave(get);
    }
  },

  mergeSketchLayerDown: (layerId) => {
    const state = get();
    const flat = buildFlattenedLayerTree(state.layers, state.folders, state.items, false);
    const sketchRows = flat.filter((r) => r.kind === 'layer');
    const idx = sketchRows.findIndex((r) => r.id === layerId);
    if (idx === -1 || idx >= sketchRows.length - 1) {
      state.showToast('No sketch layer below to merge into');
      return;
    }
    const targetLayerId = sketchRows[idx + 1].id;
    state.pushHistory();

    const nextStrokes = state.strokes.map((st) =>
      (st.layerId ?? 'layer-1') === layerId ? { ...st, layerId: targetLayerId } : st
    );
    const nextLayers = state.layers.filter((l) => l.id !== layerId);
    set({
      layers: nextLayers,
      strokes: nextStrokes,
      activeLayerId: targetLayerId,
      selectedLayerKeys: [nodeKey('layer', targetLayerId)],
    });
    scheduleSave(get);
    get().showToast('Merged layer down');
  },

  addStroke: (stroke) => {
    get().pushHistory();
    set((s) => ({ strokes: [...s.strokes, stroke] }));
    scheduleSave(get);
  },

  deleteStroke: (id) => {
    get().pushHistory();
    set((s) => ({
      strokes: s.strokes.filter((st) => st.id !== id),
      selectedStrokeIds: s.selectedStrokeIds.filter((sid) => sid !== id),
    }));
    scheduleSave(get);
  },

  setSelectedStrokeIds: (selectedStrokeIds) => set({ selectedStrokeIds }),

  moveStrokes: (ids, dx, dy) => {
    if (ids.length === 0 || (dx === 0 && dy === 0)) return;
    const idSet = new Set(ids);
    set((s) => ({
      strokes: s.strokes.map((st) => {
        if (!idSet.has(st.id)) return st;
        return {
          ...st,
          points: st.points.map(([x, y, p]) => [x + dx, y + dy, p] as [number, number, number]),
          stamp: st.stamp ? { ...st.stamp, x: st.stamp.x + dx, y: st.stamp.y + dy } : undefined,
        };
      }),
    }));
    scheduleSave(get);
  },

  deleteSelectedStrokes: () => {
    const ids = get().selectedStrokeIds;
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    get().pushHistory();
    set((s) => ({
      strokes: s.strokes.filter((st) => !idSet.has(st.id)),
      selectedStrokeIds: [],
    }));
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
      folders: DEFAULT_FOLDERS,
      activeLayerId: 'layer-1',
      selectedLayerKeys: [nodeKey('layer', 'layer-1')],
      selectedIds: [],
  selectedStrokeIds: [],
  deletingIds: [],
      viewport: { x: 0, y: 0, zoom: 1 },
    });
    scheduleSave(get);
    get().showToast('Cleared board (Ctrl+Z to undo!)');
  },
}));
