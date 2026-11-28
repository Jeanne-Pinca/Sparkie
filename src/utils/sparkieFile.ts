import {
  isTauriRuntime,
  pickOpenSparkiePath,
  pickSaveSparkiePath,
  readSparkieFileNative,
  writeSparkieFileNative,
} from './desktop';
import type {
  CanvasItem,
  Layer,
  LayerFolder,
  SparkieBrushPreset,
  SparkieProjectFile,
  StrokeItem,
  ThemeName,
  Viewport,
} from '../types/canvas';

export interface BoardExportPayload {
  id: string;
  name: string;
  folderId?: string | null;
  thumbnailUrl?: string;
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

export function getDisplayFileName(pathOrName: string): string {
  const parts = pathOrName.split(/[\\/]/);
  return parts[parts.length - 1] || pathOrName;
}

function isAbsoluteDiskPath(path?: string | null): path is string {
  if (!path) return false;
  return /^[a-zA-Z]:[\\/]/.test(path) || path.startsWith('/') || path.startsWith('\\\\');
}

/**
 * Serializes board state into the official Sparkie project file structure.
 */
export function serializeSparkieProject(board: BoardExportPayload): string {
  const project: SparkieProjectFile = {
    format: 'sparkie',
    version: '1.0.0',
    appVersion: '0.2.1',
    savedAt: Date.now(),
    board: {
      id: board.id,
      name: board.name,
      folderId: board.folderId ?? null,
      thumbnailUrl: board.thumbnailUrl,
    },
    viewport: board.viewport,
    theme: board.theme,
    layers: board.layers,
    folders: board.folders,
    items: board.items,
    strokes: board.strokes,
    savedBrushPresets: board.savedBrushPresets,
    stabilization: board.stabilization,
    showDotGrid: board.showDotGrid,
  };

  return JSON.stringify(project);
}

/**
 * Validates and parses raw JSON or string content into a validated SparkieProjectFile.
 */
export function parseSparkieProject(content: string): SparkieProjectFile {
  let data: any;
  try {
    data = JSON.parse(content);
  } catch {
    throw new Error('Invalid project file: Not valid JSON.');
  }

  if (data.format && data.format !== 'sparkie') {
    throw new Error('Unrecognized project format. Expected a .sparkie project.');
  }

  const isSparkieFormat = data.format === 'sparkie' && data.board;

  const boardName = isSparkieFormat
    ? data.board.name || 'Imported Board'
    : data.name || 'Imported Board';
  const boardId = isSparkieFormat
    ? data.board.id || `board-${Date.now().toString(36)}`
    : data.id || `board-${Date.now().toString(36)}`;

  const items = Array.isArray(data.items) ? data.items : [];
  const strokes = Array.isArray(data.strokes) ? data.strokes : [];
  const layers = Array.isArray(data.layers) ? data.layers : [];
  const folders = Array.isArray(data.folders) ? data.folders : [];

  const viewport =
    data.viewport && typeof data.viewport.zoom === 'number'
      ? data.viewport
      : { x: 0, y: 0, zoom: 1 };

  return {
    format: 'sparkie',
    version: data.version || '1.0.0',
    appVersion: data.appVersion || '0.2.1',
    savedAt: data.savedAt || Date.now(),
    board: {
      id: boardId,
      name: boardName,
      folderId: isSparkieFormat ? data.board.folderId : null,
      thumbnailUrl: isSparkieFormat ? data.board.thumbnailUrl : data.thumbnailUrl,
    },
    viewport,
    theme: data.theme || 'babypink',
    layers,
    folders,
    items,
    strokes,
    savedBrushPresets: data.savedBrushPresets || [],
    stabilization: typeof data.stabilization === 'number' ? data.stabilization : 25,
    showDotGrid: typeof data.showDotGrid === 'boolean' ? data.showDotGrid : true,
  };
}

/**
 * Saves a board to a .sparkie file.
 * - In Tauri desktop: if `existingPath` is an absolute path on disk and `saveAs` is false,
 *   silently overwrites that exact file without opening File Explorer!
 * - Otherwise prompts native OS Save dialog, writes atomically, and returns the saved path.
 */
export async function saveSparkieFile(
  payload: BoardExportPayload,
  options?: { existingHandle?: any; existingPath?: string | null; saveAs?: boolean }
): Promise<{ fileName: string; displayName: string; handle?: any }> {
  const json = serializeSparkieProject(payload);
  const cleanName = (payload.name || 'Studio Board')
    .replace(/[\\/:*?"<>|]/g, '_')
    .trim();
  const defaultFilename = `${cleanName}.sparkie`;
  const saveAs = options?.saveAs ?? false;
  const existingPath = options?.existingPath ?? null;
  const existingHandle = options?.existingHandle;

  // 1. Native Tauri Desktop Path (Silent overwrite on existing path; native dialog on first save / Save As)
  if (isTauriRuntime()) {
    if (!saveAs && isAbsoluteDiskPath(existingPath)) {
      await writeSparkieFileNative(existingPath, json);
      return {
        fileName: existingPath,
        displayName: getDisplayFileName(existingPath),
      };
    }

    const pickedPath = await pickSaveSparkiePath(
      isAbsoluteDiskPath(existingPath) ? getDisplayFileName(existingPath) : defaultFilename
    );
    if (!pickedPath) {
      throw new Error('Save cancelled');
    }
    const finalPath = pickedPath.toLowerCase().endsWith('.sparkie')
      ? pickedPath
      : `${pickedPath}.sparkie`;
    await writeSparkieFileNative(finalPath, json);
    return {
      fileName: finalPath,
      displayName: getDisplayFileName(finalPath),
    };
  }

  // 2. Web File System Access API: Direct write if an existing file handle is already linked
  if (!saveAs && existingHandle && typeof existingHandle.createWritable === 'function') {
    try {
      const writable = await existingHandle.createWritable();
      await writable.write(json);
      await writable.close();
      const name = existingHandle.name || defaultFilename;
      return { fileName: name, displayName: name, handle: existingHandle };
    } catch {
      // Handle may have lost permission; fall through to picker
    }
  }

  // 3. Modern Browser File System Access API
  const win = window as any;
  if (typeof win.showSaveFilePicker === 'function') {
    try {
      const handle = await win.showSaveFilePicker({
        suggestedName: defaultFilename,
        types: [
          {
            description: 'Sparkie Project (*.sparkie)',
            accept: {
              'application/x-sparkie': ['.sparkie'],
              'application/json': ['.json'],
            },
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(json);
      await writable.close();
      const name = handle.name || defaultFilename;
      return { fileName: name, displayName: name, handle };
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        throw new Error('Save cancelled');
      }
    }
  }

  // 4. Fallback: Browser Blob download link
  const blob = new Blob([json], { type: 'application/x-sparkie;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = defaultFilename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 4000);

  return { fileName: defaultFilename, displayName: defaultFilename };
}

/**
 * Prompts user to open a .sparkie file via native Tauri dialog (persisting full path for Ctrl+S overwrite)
 * or web File System Access API / hidden input fallback.
 */
export async function openSparkieFileDialog(): Promise<{
  project: SparkieProjectFile;
  fileName: string;
  handle?: any;
}> {
  // 1. Native Tauri Desktop Dialog
  if (isTauriRuntime()) {
    const pickedPath = await pickOpenSparkiePath();
    if (!pickedPath) {
      throw new Error('Open cancelled');
    }
    const text = await readSparkieFileNative(pickedPath);
    const project = parseSparkieProject(text);
    return { project, fileName: pickedPath };
  }

  // 2. Modern File System Access API
  const win = window as any;
  if (typeof win.showOpenFilePicker === 'function') {
    try {
      const [handle] = await win.showOpenFilePicker({
        types: [
          {
            description: 'Sparkie Project (*.sparkie)',
            accept: {
              'application/x-sparkie': ['.sparkie'],
              'application/json': ['.json', '.sparkie'],
            },
          },
        ],
        multiple: false,
      });
      const file = await handle.getFile();
      const text = await file.text();
      const project = parseSparkieProject(text);
      return { project, fileName: file.name, handle };
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        throw new Error('Open cancelled');
      }
    }
  }

  // 3. Hidden HTML Input fallback
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.sparkie,.json';
    input.style.display = 'none';

    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) {
        reject(new Error('No file selected'));
        return;
      }
      try {
        const text = await file.text();
        const project = parseSparkieProject(text);
        resolve({ project, fileName: file.name });
      } catch (err) {
        reject(err);
      } finally {
        document.body.removeChild(input);
      }
    };

    input.oncancel = () => {
      document.body.removeChild(input);
      reject(new Error('Open cancelled'));
    };

    document.body.appendChild(input);
    input.click();
  });
}
