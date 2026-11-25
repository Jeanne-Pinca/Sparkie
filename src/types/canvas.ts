export type ThemeName = 'babypink' | 'sketchbook' | 'midnight' | 'pastel';

export type BrushType = 'fountain' | 'highlighter' | 'dotted' | 'pencil' | 'soft';

export type EraserMode = 'precise' | 'stroke';

export type ToolType = 'select' | 'hand' | 'note' | 'text' | 'palette' | BrushType | 'eraser';

export interface BaseCanvasItem {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
}

export interface ImageItem extends BaseCanvasItem {
  type: 'image';
  src: string; // Data URL or Object URL
  name: string;
  flippedX?: boolean;
  opacity?: number;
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
  brush: BrushType;
  color: string;
  size: number;
  opacity?: number;
  points: StrokePoint[];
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
