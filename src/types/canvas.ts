export type ThemeName = 'babypink' | 'sketchbook' | 'midnight' | 'pastel';

export type BrushType =
  | 'fountain'
  | 'pencil'
  | 'denseSketch'
  | 'soft'
  | 'oil'
  | 'highlighter'
  | 'dotted';

export interface BrushDynamicsConfig {
  penPressure: boolean;
  velocity: boolean;
  /** Minimum value 0..1 when pressure is lightest */
  minValue: number;
  /** Per-parameter cubic Bezier response curve [x1, y1, x2, y2] */
  curve?: [number, number, number, number];
}

export type ToolPropId =
  | 'brushSize'
  | 'opacity'
  | 'density'
  | 'hardness'
  | 'thickness'
  | 'angle'
  | 'spacing'
  | 'texture'
  | 'paintAmount'
  | 'colorStretch'
  | 'subColorMix'
  | 'stabilization'
  | 'taper';

export interface SparkieBrushPreset {
  id: string;
  name: string;
  baseBrush: BrushType;
  size: number;
  opacity: number;
  density: number;
  hardness: number;
  textureGrain: number;
  paintAmount: number;
  colorStretch: number;
  subColorMix: number;
  stabilization: number;
  thickness?: number;
  angle?: number;
  followDirection?: boolean;
  spacing?: number;
  startTaper?: number;
  endTaper?: number;
  /** Dotted brush shape & scatter parameters */
  dottedShape?: DottedShape;
  dottedLength?: number;
  dottedScatter?: number;
  dottedSizeJitter?: number;
  dottedOpacityJitter?: number;
  sizeDynamics?: BrushDynamicsConfig;
  opacityDynamics?: BrushDynamicsConfig;
  densityDynamics?: BrushDynamicsConfig;
  paintAmountDynamics?: BrushDynamicsConfig;
}

export type EraserMode = 'precise' | 'stroke';

export type LassoMode = 'replace' | 'add' | 'subtract';

export type LiquifyMode = 'push' | 'expand' | 'pinch';

export type SymmetryAxis = 'off' | 'vertical' | 'horizontal';

export type CutoutMode = 'freehand' | 'polygon' | 'magicBg';

export type DottedShape = 'circle' | 'square' | 'diamond' | 'star' | 'heart';

export type BrushCursorStyle =
  | 'circle'
  | 'circleDot'
  | 'circleCross'
  | 'toolIcon'
  | 'crosshair'
  | 'arrow';

export type ToolType =
  | 'select'
  | 'hand'
  | 'lasso'
  | 'transform'
  | 'cutout'
  | 'bucket'
  | 'liquify'
  | 'frame'
  | 'note'
  | 'text'
  | 'palette'
  | BrushType
  | 'eraser';

export type WorkspaceTab = 'folders' | 'canvas' | 'browser' | 'newtab';

export interface BoardTab {
  id: string;
  boardId?: string;
  name: string;
  isViewClone?: boolean;
  savedViewport?: Viewport;
}

/** GeoJSON MultiPolygon in world coordinates: Array<Polygon>, Polygon = [outerRing, ...holeRings] */
export type SelectionRegion = [number, number][][][];

export interface PixelStampData {
  dataUrl: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** When true (Liquify), atomically replaces exact integer device pixels with zero zoom seam! */
  replaceRect?: boolean;
}

export interface LayerFolder {
  id: string;
  name: string;
  visible: boolean;
  opacity: number;
  collapsed: boolean;
  locked?: boolean;
  parentId?: string | null;
  order: number;
}

export interface StudioFolder {
  id: string;
  name: string;
  tint: string;
  sticker: string;
  coverImage?: string;
  createdAt: number;
  updatedAt: number;
}

export interface BoardSummary {
  id: string;
  name: string;
  folderId?: string | null;
  filePath?: string | null;
  thumbnailUrl?: string;
  itemCount: number;
  strokeCount: number;
  updatedAt: number;
  createdAt?: number;
}

export interface SparkieProjectFile {
  format: 'sparkie';
  version: '1.0.0';
  appVersion: string;
  savedAt: number;
  board: {
    id: string;
    name: string;
    folderId?: string | null;
    thumbnailUrl?: string;
  };
  viewport: Viewport;
  theme: ThemeName;
  layers: Layer[];
  folders: LayerFolder[];
  items: CanvasItem[];
  strokes: StrokeItem[];
  savedBrushPresets?: SparkieBrushPreset[];
  stabilization?: number;
  showDotGrid?: boolean;
}

export type LayerBlendMode =
  | 'normal'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'lighter'
  | 'soft-light'
  | 'darken'
  | 'lighten';

export interface Layer {
  id: string;
  name: string;
  visible: boolean;
  opacity: number;
  zIndex: number;
  locked?: boolean;
  parentId?: string | null;
  order?: number;
  /** Optional Artboard Frame ID: clips this sketch layer to the frame & moves with it */
  frameId?: string | null;
  /** CSP-style layer blend mode (Normal, Multiply, Screen, Overlay, Add/Glow, etc.) */
  blendMode?: LayerBlendMode;
  /** Lock transparent pixels on this sketch layer (Alpha Lock) */
  alphaLock?: boolean;
  /** Clip this sketch layer to the non-clipped sketch layer directly below it */
  clippedToBelow?: boolean;
}

export interface BaseCanvasItem {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  rotation?: number;
  visible?: boolean;
  opacity?: number;
  locked?: boolean;
  parentId?: string | null;
  order?: number;
}

export interface CutoutNode {
  x: number;
  y: number;
  /** Incoming Bezier handle offset relative to (x, y) */
  hIn?: [number, number];
  /** Outgoing Bezier handle offset relative to (x, y) */
  hOut?: [number, number];
  /** 'smooth' keeps handles collinear; 'corner' allows sharp corners */
  mode?: 'smooth' | 'corner';
}

export interface ImageItem extends BaseCanvasItem {
  type: 'image';
  src: string; // Data URL or Object URL
  name: string;
  flippedX?: boolean;
  opacity?: number;
  showDetails?: boolean;
  /** Toggleable non-destructive white die-cut scrapbook sticker outline */
  stickerOutline?: boolean;
  /** Stored non-destructive cutout metadata so users can re-open and adjust the cutout anytime */
  cutoutMeta?: {
    originalSrc: string;
    normPoints: [number, number][];
    normNodes?: CutoutNode[];
    normRegion?: SelectionRegion;
    flippedX?: boolean;
    smoothCurve?: boolean;
    smoothness?: number;
    featherPx?: number;
    /** Natural pixel bounding rect of the original image for accurate re-editing */
    origWidth: number;
    origHeight: number;
  };
}

export interface NoteItem extends BaseCanvasItem {
  type: 'note';
  title: string;
  content: string;
  bgColor: string;
}

export interface ColorSwatch {
  id: string;
  hex: string;
  label: string;
}

export interface PaletteItem extends BaseCanvasItem {
  type: 'palette';
  title: string;
  swatches: ColorSwatch[];
}

export interface SwatchItem extends BaseCanvasItem {
  type: 'swatch';
  hex: string;
  label: string;
}

export interface TextItem extends BaseCanvasItem {
  type: 'text';
  content: string;
  fontSize: number;
  fontFamily?: string;
  color: string;
  bold?: boolean;
}

export type FrameGuideType = 'none' | 'thirds' | 'center' | 'golden';

export interface FramePreset {
  id: string;
  name: string;
  width: number;
  height: number;
  aspectLabel?: string;
  builtIn?: boolean;
}

export interface FrameItem extends BaseCanvasItem {
  type: 'frame';
  title: string;
  bgColor: string;
  guide: FrameGuideType;
  presetId?: string;
  collapsed?: boolean;
}

export type CanvasItem = ImageItem | NoteItem | PaletteItem | SwatchItem | TextItem | FrameItem;

/** [worldX, worldY, pressure] */
export type StrokePoint = [number, number, number];

export interface StrokeItem {
  id: string;
  layerId?: string;
  brush: BrushType | 'lassoFill' | 'pixelStamp';
  color: string;
  size: number;
  opacity?: number;
  density?: number;
  hardness?: number;
  textureGrain?: number;
  paintAmount?: number;
  colorStretch?: number;
  subColorMix?: number;
  /** CSP Brush Tip & Taper parameters */
  thickness?: number;
  angle?: number;
  followDirection?: boolean;
  spacing?: number;
  startTaper?: number;
  endTaper?: number;
  /** Dotted brush shape & scatter parameters */
  dottedShape?: DottedShape;
  dottedLength?: number;
  dottedScatter?: number;
  dottedSizeJitter?: number;
  dottedOpacityJitter?: number;
  /** Immutable snapshot of dynamics active when stroke was created (prevents past strokes from mutating!) */
  dynamicsSnapshot?: {
    curve: [number, number, number, number];
    sizePressure: boolean;
    sizeVelocity: boolean;
    sizeMin: number;
    sizeCurve?: [number, number, number, number];
    opacityPressure: boolean;
    opacityVelocity: boolean;
    opacityMin: number;
    opacityCurve?: [number, number, number, number];
    densityPressure: boolean;
    densityVelocity: boolean;
    densityMin: number;
    densityCurve?: [number, number, number, number];
  };
  /** Per-point wet-mixed RGB hex colors sampled live from the canvas for Impasto Oil / Dense Sketch */
  oilColors?: string[];
  points: StrokePoint[];
  /** Used when brush === 'lassoFill' (Fill or Backspace Erase) */
  region?: SelectionRegion;
  /** Optional CSP clipping mask so drawing stays strictly inside active marching ants */
  clipRegion?: SelectionRegion;
  /** Used when brush === 'pixelStamp' (CSP Ctrl+Drag cut-and-move pixel cutout) */
  stamp?: PixelStampData;
  /** True when drawn with a real pressure-sensitive stylus (XP-Pen / Windows Ink / Apple Pencil) */
  isPen?: boolean;
  /** True when drawn with Alpha Lock enabled (composites via source-atop) */
  alphaLocked?: boolean;
  /** True for Precise Eraser or CSP 'C' Transparent-Color Pen (erases via destination-out) */
  isEraser?: boolean;
}

export interface Viewport {
  x: number;
  y: number;
  zoom: number;
}
