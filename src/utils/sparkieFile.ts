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

/**
 * Serializes board state into the official Sparkie project file structure.
 */
export function serializeSparkieProject(board: BoardExportPayload): string {
  const project: SparkieProjectFile = {
    format: 'sparkie',
    version: '1.0.0',
    appVersion: '0.2.0',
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

  return JSON.stringify(project, null, 2);
}

/**
 * Validates and parses raw JSON or string content into a validated SparkieProjectFile.
 */
export function parseSparkieProject(content: string): SparkieProjectFile {
  let data: any;
  try {
    data = JSON.parse(content);
  } catch (err) {
    throw new Error('Invalid project file: Not valid JSON.');
  }

  // Accept valid Sparkie files or legacy raw board dumps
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
    appVersion: data.appVersion || '0.2.0',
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
 * Saves a board to a .sparkie file using the File System Access API (showSaveFilePicker)
 * or web fallback (Blob download). Returns the filename and optional file handle.
 */
export async function saveSparkieFile(
  payload: BoardExportPayload,
  existingHandle?: any
): Promise<{ fileName: string; handle?: any }> {
  const json = serializeSparkieProject(payload);
  const cleanName = (payload.name || 'Studio Board')
    .replace(/[\\/:*?"<>|]/g, '_')
    .trim();
  const defaultFilename = `${cleanName}.sparkie`;

  // 1. Direct write if an existing file handle is already linked
  if (existingHandle && typeof existingHandle.createWritable === 'function') {
    try {
      const writable = await existingHandle.createWritable();
      await writable.write(json);
      await writable.close();
      return { fileName: existingHandle.name || defaultFilename, handle: existingHandle };
    } catch {
      // Handle may have lost permission or become invalid; fall through to picker
    }
  }

  // 2. Modern Native File System Access API (WebView2 & Chromium)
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
      return { fileName: handle.name || defaultFilename, handle };
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        throw new Error('Save cancelled');
      }
      // If error other than abort, continue to fallback
    }
  }

  // 3. Fallback: Browser Blob download link
  const blob = new Blob([json], { type: 'application/x-sparkie;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = defaultFilename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 4000);

  return { fileName: defaultFilename };
}

/**
 * Prompts user to open a .sparkie file via File System Access API or hidden input fallback.
 */
export async function openSparkieFileDialog(): Promise<{
  project: SparkieProjectFile;
  fileName: string;
  handle?: any;
}> {
  const win = window as any;

  // 1. Modern File System Access API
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

  // 2. Hidden HTML Input fallback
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
