import Dexie, { type EntityTable } from 'dexie';
import type {
  CanvasItem,
  Layer,
  LayerFolder,
  SparkieBrushPreset,
  StrokeItem,
  ThemeName,
  Viewport,
} from '../types/canvas';

export interface BoardRecord {
  id: string;
  name: string;
  items: CanvasItem[];
  strokes: StrokeItem[];
  layers?: Layer[];
  folders?: LayerFolder[];
  savedBrushPresets?: SparkieBrushPreset[];
  viewport: Viewport;
  theme: ThemeName;
  stabilization?: number;
  pressureCurve?: [number, number, number, number];
  pressureAffectsSize?: boolean;
  pressureAffectsOpacity?: boolean;
  showDotGrid?: boolean;
  showBrushCursor?: boolean;
  allowPenToType?: boolean;
  autoSaveMode?: 'instant' | '30min';
  updatedAt: number;
}

class SparkieDatabase extends Dexie {
  boards!: EntityTable<BoardRecord, 'id'>;

  constructor() {
    super('sparkie_db');
    this.version(1).stores({
      boards: 'id, updatedAt',
    });
  }
}

export const db = new SparkieDatabase();

export const DEFAULT_BOARD_ID = 'default-studio';

export async function loadBoard(): Promise<BoardRecord | undefined> {
  return db.boards.get(DEFAULT_BOARD_ID);
}

export async function saveBoard(record: Omit<BoardRecord, 'id' | 'updatedAt'>): Promise<void> {
  await db.boards.put({
    ...record,
    id: DEFAULT_BOARD_ID,
    updatedAt: Date.now(),
  });
}
