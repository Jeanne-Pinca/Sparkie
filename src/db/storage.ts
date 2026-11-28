import Dexie, { type EntityTable } from 'dexie';
import type {
  BoardSummary,
  CanvasItem,
  Layer,
  LayerFolder,
  SparkieBrushPreset,
  StrokeItem,
  StudioFolder,
  ThemeName,
  Viewport,
} from '../types/canvas';

export interface BoardRecord {
  id: string;
  name: string;
  folderId?: string | null;
  filePath?: string | null;
  thumbnailUrl?: string;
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
  createdAt?: number;
  updatedAt: number;
}

interface MetaRecord {
  key: string;
  value: string;
}

interface FileHandleRecord {
  boardId: string;
  handle: any;
}

class SparkieDatabase extends Dexie {
  boards!: EntityTable<BoardRecord, 'id'>;
  studioFolders!: EntityTable<StudioFolder, 'id'>;
  meta!: EntityTable<MetaRecord, 'key'>;
  fileHandles!: EntityTable<FileHandleRecord, 'boardId'>;

  constructor() {
    super('sparkie_db');
    this.version(1).stores({
      boards: 'id, updatedAt',
    });
    this.version(2).stores({
      boards: 'id, folderId, updatedAt',
      studioFolders: 'id, updatedAt',
      meta: 'key',
    });
    this.version(3).stores({
      boards: 'id, folderId, updatedAt',
      studioFolders: 'id, updatedAt',
      meta: 'key',
      fileHandles: 'boardId',
    });
  }
}

export const db = new SparkieDatabase();

export async function saveBoardFileHandle(boardId: string, handle: any): Promise<void> {
  if (!handle) return;
  try {
    await db.fileHandles.put({ boardId, handle });
  } catch {
    // Non-critical if handle is not structured-cloneable
  }
}

export async function loadBoardFileHandle(boardId: string): Promise<any | null> {
  try {
    const rec = await db.fileHandles.get(boardId);
    return rec?.handle ?? null;
  } catch {
    return null;
  }
}

export const DEFAULT_BOARD_ID = 'default-studio';

export async function getActiveBoardId(): Promise<string> {
  try {
    const meta = await db.meta.get('activeBoardId');
    if (meta?.value) {
      const exists = await db.boards.get(meta.value);
      if (exists) return meta.value;
    }
    const defaultBoard = await db.boards.get(DEFAULT_BOARD_ID);
    if (defaultBoard) return DEFAULT_BOARD_ID;
    const first = await db.boards.orderBy('updatedAt').reverse().first();
    return first?.id || DEFAULT_BOARD_ID;
  } catch {
    return DEFAULT_BOARD_ID;
  }
}

export async function setActiveBoardId(id: string): Promise<void> {
  try {
    await db.meta.put({ key: 'activeBoardId', value: id });
  } catch {
    // Non-critical meta save
  }
}

export async function loadBoard(id?: string): Promise<BoardRecord | undefined> {
  try {
    const targetId = id || (await getActiveBoardId());
    const found = await db.boards.get(targetId);
    if (found) return found;

    // Fallback to default studio board if specific target was missing
    if (targetId !== DEFAULT_BOARD_ID) {
      return await db.boards.get(DEFAULT_BOARD_ID);
    }
    return undefined;
  } catch (err) {
    console.error('Sparkie loadBoard error:', err);
    return undefined;
  }
}

export async function saveBoard(
  record: Omit<BoardRecord, 'updatedAt'> & { id?: string; updatedAt?: number }
): Promise<void> {
  try {
    const targetId = record.id || DEFAULT_BOARD_ID;
    const existing = await db.boards.get(targetId);
    await db.boards.put({
      ...record,
      id: targetId,
      createdAt: existing?.createdAt || record.createdAt || Date.now(),
      updatedAt: Date.now(),
    });
    await setActiveBoardId(targetId);
  } catch (err) {
    console.error('Sparkie saveBoard error:', err);
  }
}

export async function listBoards(): Promise<BoardRecord[]> {
  try {
    return await db.boards.orderBy('updatedAt').reverse().toArray();
  } catch {
    return [];
  }
}

/**
 * Lightweight board metadata list (omits heavy image items & strokes arrays from memory
 * to prevent V8 OOM crashes when users have multiple image-heavy boards).
 */
export async function listBoardSummaries(): Promise<BoardSummary[]> {
  try {
    const summaries: BoardSummary[] = [];
    await db.boards
      .orderBy('updatedAt')
      .reverse()
      .each((b) => {
        summaries.push({
          id: b.id,
          name: b.name || 'Untitled Board',
          folderId: b.folderId ?? null,
          filePath: b.filePath ?? null,
          thumbnailUrl: b.thumbnailUrl,
          itemCount: Array.isArray(b.items) ? b.items.length : 0,
          strokeCount: Array.isArray(b.strokes) ? b.strokes.length : 0,
          updatedAt: b.updatedAt,
          createdAt: b.createdAt,
        });
      });
    return summaries;
  } catch {
    return [];
  }
}

export async function createBoard(
  name?: string,
  folderId?: string | null,
  initialData?: Partial<BoardRecord>
): Promise<BoardRecord> {
  const newId = `board-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const now = Date.now();
  const board: BoardRecord = {
    id: newId,
    name: name?.trim() || 'New Studio Board',
    folderId: folderId ?? null,
    items: initialData?.items || [],
    strokes: initialData?.strokes || [],
    layers: initialData?.layers || [
      {
        id: 'layer-1',
        name: 'Sketch Layer 1',
        visible: true,
        opacity: 1,
        zIndex: 10,
        parentId: null,
        order: 1,
      },
    ],
    folders: initialData?.folders || [],
    viewport: initialData?.viewport || { x: 0, y: 0, zoom: 1 },
    theme: initialData?.theme || 'babypink',
    createdAt: now,
    updatedAt: now,
    ...initialData,
  };
  await db.boards.put(board);
  await setActiveBoardId(newId);
  return board;
}

export async function duplicateBoard(id: string): Promise<BoardRecord | undefined> {
  const orig = await db.boards.get(id);
  if (!orig) return undefined;
  const newId = `board-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const now = Date.now();
  const duplicated: BoardRecord = {
    ...orig,
    id: newId,
    name: `${orig.name} (Copy)`,
    createdAt: now,
    updatedAt: now,
    filePath: null, // Reset disk file association for copies
  };
  await db.boards.put(duplicated);
  return duplicated;
}

export async function deleteBoard(id: string): Promise<void> {
  await db.boards.delete(id);
  const activeId = await getActiveBoardId();
  if (activeId === id) {
    const remaining = await listBoards();
    if (remaining.length > 0) {
      await setActiveBoardId(remaining[0].id);
    } else {
      await setActiveBoardId(DEFAULT_BOARD_ID);
    }
  }
}

export async function listStudioFolders(): Promise<StudioFolder[]> {
  try {
    return await db.studioFolders.orderBy('updatedAt').reverse().toArray();
  } catch {
    return [];
  }
}

export async function saveStudioFolder(folder: StudioFolder): Promise<void> {
  await db.studioFolders.put({
    ...folder,
    updatedAt: Date.now(),
  });
}

export async function deleteStudioFolder(folderId: string): Promise<void> {
  await db.studioFolders.delete(folderId);
  // Unlink any boards that belonged to this folder
  const boardsInFolder = await db.boards.where('folderId').equals(folderId).toArray();
  for (const b of boardsInFolder) {
    await db.boards.update(b.id, { folderId: null });
  }
}
