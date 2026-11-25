export type ThemeName = 'babypink' | 'sketchbook' | 'midnight' | 'pastel';

export type BrushType = 'fountain' | 'highlighter' | 'dotted' | 'pencil' | 'soft';

export type EraserMode = 'precise' | 'stroke';

export type LassoMode = 'replace' | 'add' | 'subtract';

export type ToolType = 'select' | 'hand' | 'lasso' | 'note' | 'text' | 'palette' | BrushType | 'eraser';

export type WorkspaceTab = 'folders' | 'canvas' | 'browser';

/** GeoJSON MultiPolygon in world coordinates: Array<Polygon>, Polygon = [outerRing, ...holeRings] */
export type SelectionRegion = [number, number][][][];

export interface PixelStampData {
  dataUrl: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Layer {
  id: string;
  name: string;
  visible: boolean;
  opacity: number;
  zIndex: number;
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
}

export interface ImageItem extends BaseCanvasItem {
  type: 'image';
  src: string; // Data URL or Object URL
  name: string;
  flippedX?: boolean;
  opacity?: number;
  showDetails?: boolean;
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
  color: string;
  bold?: boolean;
}

export type CanvasItem = ImageItem | NoteItem | PaletteItem | SwatchItem | TextItem;

/** [worldX, worldY, pressure] */
export type StrokePoint = [number, number, number];

export interface StrokeItem {
  id: string;
  layerId?: string;
  brush: BrushType | 'lassoFill' | 'pixelStamp';
  color: string;
  size: number;
  opacity?: number;
  hardness?: number;
  points: StrokePoint[];
  /** Used when brush === 'lassoFill' (Fill or Backspace Erase) */
  region?: SelectionRegion;
  /** Optional CSP clipping mask so drawing stays strictly inside active marching ants */
  clipRegion?: SelectionRegion;
  /** Used when brush === 'pixelStamp' (CSP Ctrl+Drag cut-and-move pixel cutout) */
  stamp?: PixelStampData;
  /** True when drawn with a real pressure-sensitive stylus (XP-Pen / Windows Ink / Apple Pencil) */
  isPen?: boolean;
  /** True for Precise Eraser or CSP 'C' Transparent-Color Pen (erases via destination-out) */
  isEraser?: boolean;
}

export interface Viewport {
  x: number;
  y: number;
  zoom: number;
}
