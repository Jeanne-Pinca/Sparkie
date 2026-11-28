import type { CanvasItem, Layer, LayerFolder } from '../types/canvas';

export type LayerNodeKind = 'folder' | 'layer' | 'item';

export interface LayerNodeRef {
  kind: LayerNodeKind;
  id: string;
}

export interface FlattenedTreeRow {
  kind: LayerNodeKind;
  id: string;
  parentId: string | null;
  depth: number;
  order: number;
  /** Bottom-to-top render z-index (1 = bottommost, N = topmost) */
  effectiveZ: number;
  effectiveVisible: boolean;
  effectiveOpacity: number;
  effectiveLocked: boolean;
  data: LayerFolder | Layer | CanvasItem;
}

export const DEFAULT_ITEMS_FOLDER_ID = 'folder-board-items';

export function nodeKey(kind: LayerNodeKind, id: string): string {
  return `${kind}:${id}`;
}

export function parseNodeKey(key: string): LayerNodeRef | null {
  const idx = key.indexOf(':');
  if (idx === -1) return null;
  const kind = key.slice(0, idx) as LayerNodeKind;
  const id = key.slice(idx + 1);
  if (kind !== 'folder' && kind !== 'layer' && kind !== 'item') return null;
  return { kind, id };
}

/** Returns true if `candidateParentId` is `folderId` itself or a descendant of `folderId`. */
export function isFolderDescendant(
  folders: LayerFolder[],
  folderId: string,
  candidateParentId: string | null
): boolean {
  let curr = candidateParentId;
  const visited = new Set<string>();
  while (curr) {
    if (curr === folderId) return true;
    if (visited.has(curr)) return true;
    visited.add(curr);
    const parent = folders.find((f) => f.id === curr);
    curr = parent?.parentId ?? null;
  }
  return false;
}

interface RawChild {
  kind: LayerNodeKind;
  id: string;
  parentId: string | null;
  order: number;
  data: LayerFolder | Layer | CanvasItem;
}

/**
 * Builds the CSP-style top-to-bottom display list AND computes exact bottom-to-top `effectiveZ`
 * plus multiplicative `effectiveOpacity`, `effectiveVisible`, and `effectiveLocked` from ancestor folders.
 *
 * When `respectCollapsed` is true (used by LayersPanel UI), children of collapsed folders are hidden
 * from the returned display list. When false (used by InfiniteCanvas renderer), ALL nodes are returned
 * so z-index & rendering are unaffected by collapsing a folder!
 */
export function buildFlattenedLayerTree(
  layers: Layer[],
  folders: LayerFolder[],
  items: CanvasItem[],
  respectCollapsed = false
): FlattenedTreeRow[] {
  const folderIds = new Set(folders.map((f) => f.id));
  const frameIds = new Set(items.filter((i) => i.type === 'frame').map((i) => i.id));
  const containerIds = new Set<string>([...folderIds, ...frameIds]);
  const normalizeParent = (pid?: string | null): string | null =>
    pid && containerIds.has(pid) ? pid : null;

  const isContainerDescendant = (ancestorId: string, candidateParentId: string | null): boolean => {
    let curr = candidateParentId;
    const visited = new Set<string>();
    while (curr) {
      if (curr === ancestorId) return true;
      if (visited.has(curr)) return true;
      visited.add(curr);
      const f = folders.find((fl) => fl.id === curr);
      if (f) {
        curr = normalizeParent(f.parentId);
      } else {
        const it = items.find((item) => item.id === curr);
        curr = it ? normalizeParent(it.parentId) : null;
      }
    }
    return false;
  };

  const childrenMap = new Map<string | null, RawChild[]>();
  const pushChild = (child: RawChild) => {
    const list = childrenMap.get(child.parentId) ?? [];
    list.push(child);
    childrenMap.set(child.parentId, list);
  };

  for (const f of folders) {
    const pid = normalizeParent(f.parentId);
    const safePid = pid && isContainerDescendant(f.id, pid) ? null : pid;
    pushChild({ kind: 'folder', id: f.id, parentId: safePid, order: f.order ?? 0, data: f });
  }
  for (const l of layers) {
    // Support both explicit parentId and legacy frameId nesting
    const rawPid = l.parentId ?? l.frameId ?? null;
    pushChild({
      kind: 'layer',
      id: l.id,
      parentId: normalizeParent(rawPid),
      order: l.order ?? l.zIndex ?? 0,
      data: l,
    });
  }
  for (const it of items) {
    const pid = normalizeParent(it.parentId);
    const safePid = pid && it.type === 'frame' && isContainerDescendant(it.id, pid) ? null : pid;
    pushChild({
      kind: 'item',
      id: it.id,
      parentId: safePid,
      order: it.order ?? it.zIndex ?? 0,
      data: it,
    });
  }

  // Sort every sibling group descending by order (highest order = top of panel = frontmost on canvas)
  for (const list of childrenMap.values()) {
    list.sort((a, b) => b.order - a.order);
  }

  // First pass: full traversal (ignoring collapsed) for display order
  const fullOrder: Omit<FlattenedTreeRow, 'effectiveZ'>[] = [];

  const visit = (
    parentId: string | null,
    depth: number,
    ancVisible: boolean,
    ancOpacity: number,
    ancLocked: boolean,
    skipCollapsed: boolean,
    out: Omit<FlattenedTreeRow, 'effectiveZ'>[]
  ) => {
    const siblings = childrenMap.get(parentId) ?? [];
    for (const child of siblings) {
      if (child.kind === 'folder') {
        const folder = child.data as LayerFolder;
        const effVis = ancVisible && folder.visible;
        const effOp = ancOpacity * Math.max(0, Math.min(1, folder.opacity ?? 1));
        const effLock = ancLocked || Boolean(folder.locked);
        out.push({
          kind: 'folder',
          id: folder.id,
          parentId,
          depth,
          order: child.order,
          effectiveVisible: effVis,
          effectiveOpacity: effOp,
          effectiveLocked: effLock,
          data: folder,
        });
        if (!skipCollapsed || !folder.collapsed) {
          visit(folder.id, depth + 1, effVis, effOp, effLock, skipCollapsed, out);
        }
      } else if (child.kind === 'layer') {
        const layer = child.data as Layer;
        const effVis = ancVisible && layer.visible;
        const effOp = ancOpacity * Math.max(0, Math.min(1, layer.opacity ?? 1));
        const effLock = ancLocked || Boolean(layer.locked);
        out.push({
          kind: 'layer',
          id: layer.id,
          parentId,
          depth,
          order: child.order,
          effectiveVisible: effVis,
          effectiveOpacity: effOp,
          effectiveLocked: effLock,
          data: layer,
        });
      } else {
        const item = child.data as CanvasItem;
        const effVis = ancVisible && item.visible !== false;
        const effOp = ancOpacity * Math.max(0, Math.min(1, item.opacity ?? 1));
        const effLock = ancLocked || Boolean(item.locked);
        out.push({
          kind: 'item',
          id: item.id,
          parentId,
          depth,
          order: child.order,
          effectiveVisible: effVis,
          effectiveOpacity: effOp,
          effectiveLocked: effLock,
          data: item,
        });
        if (item.type === 'frame' && (!skipCollapsed || !item.collapsed)) {
          visit(item.id, depth + 1, effVis, effOp, effLock, skipCollapsed, out);
        }
      }
    }
  };

  visit(null, 0, true, 1, false, false, fullOrder);

  // Build render-priority order (top-to-bottom): for Artboard Frames, children get HIGHER zIndex
  // than the Frame's paper background so board items & sketch layers inside a Frame always appear ON TOP of it!
  const renderOrderKeys: string[] = [];
  const visitRender = (parentId: string | null) => {
    const siblings = childrenMap.get(parentId) ?? [];
    for (const child of siblings) {
      if (child.kind === 'folder') {
        renderOrderKeys.push(nodeKey('folder', child.id));
        visitRender(child.id);
      } else if (child.kind === 'item' && (child.data as CanvasItem).type === 'frame') {
        visitRender(child.id);
        renderOrderKeys.push(nodeKey('item', child.id));
      } else {
        renderOrderKeys.push(nodeKey(child.kind, child.id));
      }
    }
  };
  visitRender(null);

  // Assign bottom-to-top zIndex (last in renderOrderKeys = 1, first = N)
  const total = renderOrderKeys.length;
  const zByKey = new Map<string, number>();
  renderOrderKeys.forEach((k, idx) => {
    zByKey.set(k, total - idx);
  });

  if (!respectCollapsed) {
    return fullOrder.map((row) => ({
      ...row,
      effectiveZ: zByKey.get(nodeKey(row.kind, row.id)) ?? 1,
    }));
  }

  const uiRows: Omit<FlattenedTreeRow, 'effectiveZ'>[] = [];
  visit(null, 0, true, 1, false, true, uiRows);
  return uiRows.map((row) => ({
    ...row,
    effectiveZ: zByKey.get(nodeKey(row.kind, row.id)) ?? 1,
  }));
}

/**
 * Reorders one or more nodes (`dragNodes`) relative to `target` with placement `'above' | 'below' | 'inside'`.
 * Returns updated `layers`, `folders`, `items` with clean sequential sibling `order` and recalculated `zIndex`.
 */
export function moveNodesInTree(
  layers: Layer[],
  folders: LayerFolder[],
  items: CanvasItem[],
  dragNodes: LayerNodeRef[],
  target: LayerNodeRef,
  position: 'above' | 'below' | 'inside'
): { layers: Layer[]; folders: LayerFolder[]; items: CanvasItem[] } {
  if (dragNodes.length === 0) return { layers, folders, items };

  const folderIds = new Set(folders.map((f) => f.id));
  const frameIds = new Set(items.filter((i) => i.type === 'frame').map((i) => i.id));
  const containerIds = new Set<string>([...folderIds, ...frameIds]);
  const normalizeParent = (pid?: string | null): string | null =>
    pid && containerIds.has(pid) ? pid : null;

  const isContainerDescendant = (ancestorId: string, candidateParentId: string | null): boolean => {
    let curr = candidateParentId;
    const visited = new Set<string>();
    while (curr) {
      if (curr === ancestorId) return true;
      if (visited.has(curr)) return true;
      visited.add(curr);
      const f = folders.find((fl) => fl.id === curr);
      if (f) {
        curr = normalizeParent(f.parentId);
      } else {
        const it = items.find((item) => item.id === curr);
        curr = it ? normalizeParent(it.parentId) : null;
      }
    }
    return false;
  };

  const findEnclosingFrameId = (parentId: string | null): string | null => {
    let curr = parentId;
    const visited = new Set<string>();
    while (curr) {
      if (frameIds.has(curr)) return curr;
      if (visited.has(curr)) return null;
      visited.add(curr);
      const f = folders.find((fl) => fl.id === curr);
      curr = f ? normalizeParent(f.parentId) : null;
    }
    return null;
  };

  // Determine destination parentId (supports dropping inside both Folders and Artboard Frames!)
  let destParentId: string | null = null;
  const targetIsFrame = target.kind === 'item' && frameIds.has(target.id);
  if (position === 'inside' && (target.kind === 'folder' || targetIsFrame)) {
    destParentId = target.id;
  } else {
    if (target.kind === 'folder') {
      destParentId = normalizeParent(folders.find((f) => f.id === target.id)?.parentId);
    } else if (target.kind === 'layer') {
      destParentId = normalizeParent(layers.find((l) => l.id === target.id)?.parentId);
    } else {
      destParentId = normalizeParent(items.find((i) => i.id === target.id)?.parentId);
    }
  }

  // Filter out invalid drags (dropping a folder/frame into itself or descendant)
  const validDrags = dragNodes.filter((d) => {
    if (d.kind === target.kind && d.id === target.id) return false;
    if (d.kind === 'folder' && isContainerDescendant(d.id, destParentId)) return false;
    if (d.kind === 'item' && frameIds.has(d.id) && isContainerDescendant(d.id, destParentId)) {
      return false;
    }
    return true;
  });
  if (validDrags.length === 0) return { layers, folders, items };

  const dragSet = new Set(validDrags.map((d) => nodeKey(d.kind, d.id)));

  // Collect all nodes currently in destParentId (excluding dragged nodes), sorted top-to-bottom (highest order first)
  type Sib = { kind: LayerNodeKind; id: string; order: number };
  const destSiblings: Sib[] = [];

  for (const f of folders) {
    if (normalizeParent(f.parentId) === destParentId && !dragSet.has(nodeKey('folder', f.id))) {
      destSiblings.push({ kind: 'folder', id: f.id, order: f.order ?? 0 });
    }
  }
  for (const l of layers) {
    if (normalizeParent(l.parentId) === destParentId && !dragSet.has(nodeKey('layer', l.id))) {
      destSiblings.push({ kind: 'layer', id: l.id, order: l.order ?? l.zIndex ?? 0 });
    }
  }
  for (const it of items) {
    if (normalizeParent(it.parentId) === destParentId && !dragSet.has(nodeKey('item', it.id))) {
      destSiblings.push({ kind: 'item', id: it.id, order: it.order ?? it.zIndex ?? 0 });
    }
  }
  destSiblings.sort((a, b) => b.order - a.order);

  // Insertion index in top-to-bottom list
  let insertIdx = 0;
  if (position === 'inside') {
    insertIdx = 0; // top of folder
  } else {
    const tIdx = destSiblings.findIndex((s) => s.kind === target.kind && s.id === target.id);
    if (tIdx === -1) {
      insertIdx = 0;
    } else {
      insertIdx = position === 'above' ? tIdx : tIdx + 1;
    }
  }

  const inserted: Sib[] = validDrags.map((d) => ({ kind: d.kind, id: d.id, order: 0 }));
  destSiblings.splice(insertIdx, 0, ...inserted);

  // Assign clean descending orders (topmost gets highest integer)
  const orderMap = new Map<string, number>();
  const totalSibs = destSiblings.length;
  destSiblings.forEach((s, idx) => {
    orderMap.set(nodeKey(s.kind, s.id), totalSibs - idx);
  });

  const nextFolders = folders.map((f) => {
    const k = nodeKey('folder', f.id);
    if (dragSet.has(k)) {
      return { ...f, parentId: destParentId, order: orderMap.get(k) ?? f.order };
    }
    if (orderMap.has(k)) {
      return { ...f, order: orderMap.get(k)! };
    }
    return f;
  });

  // Expand destination folder if user dropped something inside it
  const expandedFolders =
    position === 'inside' && target.kind === 'folder'
      ? nextFolders.map((f) => (f.id === target.id ? { ...f, collapsed: false } : f))
      : nextFolders;

  const destFrameId = findEnclosingFrameId(destParentId);
  const nextLayers = layers.map((l) => {
    const k = nodeKey('layer', l.id);
    if (dragSet.has(k)) {
      return {
        ...l,
        parentId: destParentId,
        frameId: destFrameId,
        order: orderMap.get(k) ?? l.order,
      };
    }
    if (orderMap.has(k)) {
      return { ...l, order: orderMap.get(k)! };
    }
    return l;
  });

  const nextItems = items.map((it) => {
    const k = nodeKey('item', it.id);
    let updated = it;
    if (dragSet.has(k)) {
      updated = { ...it, parentId: destParentId, order: orderMap.get(k) ?? it.order };
    } else if (orderMap.has(k)) {
      updated = { ...it, order: orderMap.get(k)! };
    }
    // Auto-expand destination Artboard Frame when dropping something inside it
    if (position === 'inside' && targetIsFrame && it.id === target.id && updated.type === 'frame') {
      updated = { ...updated, collapsed: false };
    }
    return updated;
  });

  // Recompute flattened effectiveZ and sync zIndex for compatibility
  const flat = buildFlattenedLayerTree(nextLayers, expandedFolders, nextItems, false);
  const zMap = new Map<string, number>();
  for (const row of flat) {
    zMap.set(nodeKey(row.kind, row.id), row.effectiveZ);
  }

  return {
    folders: expandedFolders,
    layers: nextLayers.map((l) => ({ ...l, zIndex: zMap.get(nodeKey('layer', l.id)) ?? l.zIndex })),
    items: nextItems.map((it) => ({ ...it, zIndex: zMap.get(nodeKey('item', it.id)) ?? it.zIndex })),
  };
}
