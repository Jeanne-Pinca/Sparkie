import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Copy,
  CornerDownRight,
  Eye,
  EyeOff,
  Folder,
  FolderOpen,
  FolderPlus,
  Frame,
  Grid2x2,
  Image as ImageIcon,
  Layers,
  Lock,
  Merge,
  Palette,
  PenTool,
  Pencil,
  Plus,
  StickyNote,
  SwatchBook,
  Trash2,
  Type,
  Ungroup,
  Unlock,
} from 'lucide-react';
import { useCanvasStore } from '../store/useCanvasStore';
import {
  buildFlattenedLayerTree,
  nodeKey,
  parseNodeKey,
  type FlattenedTreeRow,
  type LayerNodeKind,
  type LayerNodeRef,
} from '../utils/layerTree';
import type { CanvasItem, Layer, LayerBlendMode, LayerFolder } from '../types/canvas';

const BLEND_MODE_OPTIONS: { id: LayerBlendMode; label: string; short: string }[] = [
  { id: 'normal', label: 'Normal', short: '' },
  { id: 'multiply', label: 'Multiply', short: 'Mul' },
  { id: 'screen', label: 'Screen', short: 'Scr' },
  { id: 'overlay', label: 'Overlay', short: 'Ovl' },
  { id: 'lighter', label: 'Add (Glow)', short: 'Add' },
  { id: 'soft-light', label: 'Soft Light', short: 'Soft' },
  { id: 'darken', label: 'Darken', short: 'Drk' },
  { id: 'lighten', label: 'Lighten', short: 'Lgt' },
];

function getItemLabel(item: CanvasItem): string {
  switch (item.type) {
    case 'image':
      return item.name || 'Image';
    case 'note':
      return item.title || 'Sticky Note';
    case 'palette':
      return item.title || 'Palette';
    case 'swatch':
      return item.label || item.hex;
    case 'text':
      return item.content.slice(0, 24) || 'Text';
    case 'frame':
      return item.title || 'Frame';
  }
}

function getItemIcon(item: CanvasItem): React.ReactNode {
  switch (item.type) {
    case 'image':
      return <ImageIcon size={12} />;
    case 'note':
      return <StickyNote size={12} />;
    case 'palette':
      return <Palette size={12} />;
    case 'swatch':
      return <SwatchBook size={12} />;
    case 'text':
      return <Type size={12} />;
    case 'frame':
      return <Frame size={12} />;
  }
}

function getRowLabel(row: FlattenedTreeRow): string {
  if (row.kind === 'folder') return (row.data as LayerFolder).name;
  if (row.kind === 'layer') return (row.data as Layer).name;
  return getItemLabel(row.data as CanvasItem);
}

interface DropTargetState {
  target: LayerNodeRef;
  position: 'above' | 'below' | 'inside';
}

interface ContextMenuState {
  x: number;
  y: number;
  row: FlattenedTreeRow;
}

export const LayersPanel: React.FC = () => {
  const layers = useCanvasStore((s) => s.layers);
  const folders = useCanvasStore((s) => s.folders);
  const items = useCanvasStore((s) => s.items);
  const activeLayerId = useCanvasStore((s) => s.activeLayerId);
  const selectedIds = useCanvasStore((s) => s.selectedIds);
  const selectedLayerKeys = useCanvasStore((s) => s.selectedLayerKeys);

  const setSelectedLayerKeys = useCanvasStore((s) => s.setSelectedLayerKeys);
  const addLayer = useCanvasStore((s) => s.addLayer);
  const addLayerToFrame = useCanvasStore((s) => s.addLayerToFrame);
  const addFolder = useCanvasStore((s) => s.addFolder);
  const deleteLayer = useCanvasStore((s) => s.deleteLayer);
  const deleteFolder = useCanvasStore((s) => s.deleteFolder);
  const deleteItem = useCanvasStore((s) => s.deleteItem);
  const ungroupFolder = useCanvasStore((s) => s.ungroupFolder);
  const setActiveLayer = useCanvasStore((s) => s.setActiveLayer);
  const selectItem = useCanvasStore((s) => s.selectItem);
  const setSelectedIds = useCanvasStore((s) => s.setSelectedIds);
  const toggleLayerVisibility = useCanvasStore((s) => s.toggleLayerVisibility);
  const toggleFolderVisibility = useCanvasStore((s) => s.toggleFolderVisibility);
  const toggleItemVisibility = useCanvasStore((s) => s.toggleItemVisibility);
  const toggleLayerLock = useCanvasStore((s) => s.toggleLayerLock);
  const toggleFolderLock = useCanvasStore((s) => s.toggleFolderLock);
  const toggleItemLock = useCanvasStore((s) => s.toggleItemLock);
  const setLayerOpacity = useCanvasStore((s) => s.setLayerOpacity);
  const setLayerBlendMode = useCanvasStore((s) => s.setLayerBlendMode);
  const toggleLayerAlphaLock = useCanvasStore((s) => s.toggleLayerAlphaLock);
  const toggleLayerClipBelow = useCanvasStore((s) => s.toggleLayerClipBelow);
  const setFolderOpacity = useCanvasStore((s) => s.setFolderOpacity);
  const setItemOpacity = useCanvasStore((s) => s.setItemOpacity);
  const renameLayer = useCanvasStore((s) => s.renameLayer);
  const renameFolder = useCanvasStore((s) => s.renameFolder);
  const renameItem = useCanvasStore((s) => s.renameItem);
  const toggleFolderCollapsed = useCanvasStore((s) => s.toggleFolderCollapsed);
  const toggleFrameCollapsed = useCanvasStore((s) => s.toggleFrameCollapsed);
  const moveTreeNodes = useCanvasStore((s) => s.moveTreeNodes);
  const groupNodesInFolder = useCanvasStore((s) => s.groupNodesInFolder);
  const duplicateLayerNode = useCanvasStore((s) => s.duplicateLayerNode);
  const mergeSketchLayerDown = useCanvasStore((s) => s.mergeSketchLayerDown);

  const [renamingKey, setRenamingKey] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);

  // Pointer-based drag-to-reorder state (works smoothly with both XP-Pen & mouse!)
  const [draggingNodes, setDraggingNodes] = useState<LayerNodeRef[] | null>(null);
  const [dragGhostPos, setDragGhostPos] = useState<{ x: number; y: number } | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTargetState | null>(null);
  const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const dragStartRef = useRef<{
    nodes: LayerNodeRef[];
    startX: number;
    startY: number;
    active: boolean;
  } | null>(null);
  const dropTargetRef = useRef<DropTargetState | null>(null);

  const rows = useMemo(
    () => buildFlattenedLayerTree(layers, folders, items, true),
    [layers, folders, items]
  );

  // Determine primary selected row for the shared CSP Opacity slider at the top
  const primarySelectedRow = useMemo(() => {
    const primaryKey = selectedLayerKeys[selectedLayerKeys.length - 1];
    if (primaryKey) {
      const found = rows.find((r) => nodeKey(r.kind, r.id) === primaryKey);
      if (found) return found;
    }
    return rows.find((r) => r.kind === 'layer' && r.id === activeLayerId) ?? rows[0] ?? null;
  }, [rows, selectedLayerKeys, activeLayerId]);

  // Global Ctrl+G shortcut to group selected layers/items into a new folder
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'g' && !e.shiftKey) {
        const state = useCanvasStore.getState();
        const refs: LayerNodeRef[] = [];
        if (state.selectedLayerKeys.length > 0) {
          for (const k of state.selectedLayerKeys) {
            const parsed = parseNodeKey(k);
            if (parsed) refs.push(parsed);
          }
        } else if (state.selectedIds.length > 0) {
          for (const id of state.selectedIds) {
            refs.push({ kind: 'item', id });
          }
        }
        if (refs.length > 0) {
          e.preventDefault();
          groupNodesInFolder(refs);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [groupNodesInFolder]);

  // Dismiss context menu on outside click / Escape
  useEffect(() => {
    if (!contextMenu) return;
    const onDown = () => setContextMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setContextMenu(null);
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [contextMenu]);

  // Global pointer listeners during drag-to-reorder
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const st = dragStartRef.current;
      if (!st) return;

      if (!st.active) {
        if (Math.hypot(e.clientX - st.startX, e.clientY - st.startY) < 6) return;
        st.active = true;
        setDraggingNodes(st.nodes);
      }

      setDragGhostPos({ x: e.clientX, y: e.clientY });

      // Hit-test rows vertically
      let matched: DropTargetState | null = null;
      for (const row of rows) {
        const key = nodeKey(row.kind, row.id);
        const el = rowRefs.current.get(key);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (e.clientY >= rect.top && e.clientY <= rect.bottom) {
          const relY = (e.clientY - rect.top) / Math.max(1, rect.height);
          const isFrameContainer =
            row.kind === 'item' && (row.data as CanvasItem).type === 'frame';
          if (row.kind === 'folder' || isFrameContainer) {
            const pos = relY < 0.25 ? 'above' : relY > 0.75 ? 'below' : 'inside';
            matched = { target: { kind: row.kind, id: row.id }, position: pos };
          } else {
            const pos = relY < 0.5 ? 'above' : 'below';
            matched = { target: { kind: row.kind, id: row.id }, position: pos };
          }
          break;
        }
      }
      dropTargetRef.current = matched;
      setDropTarget(matched);
    };

    const onUp = () => {
      const st = dragStartRef.current;
      if (!st) return;
      if (st.active && dropTargetRef.current) {
        moveTreeNodes(st.nodes, dropTargetRef.current.target, dropTargetRef.current.position);
      }
      dragStartRef.current = null;
      dropTargetRef.current = null;
      setDraggingNodes(null);
      setDragGhostPos(null);
      setDropTarget(null);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [rows, moveTreeNodes]);

  const handleRowClick = (row: FlattenedTreeRow, e: React.MouseEvent) => {
    const key = nodeKey(row.kind, row.id);

    if (e.shiftKey && selectedLayerKeys.length > 0) {
      const anchorKey = selectedLayerKeys[0];
      const anchorIdx = rows.findIndex((r) => nodeKey(r.kind, r.id) === anchorKey);
      const currIdx = rows.findIndex((r) => nodeKey(r.kind, r.id) === key);
      if (anchorIdx !== -1 && currIdx !== -1) {
        const [start, end] = anchorIdx < currIdx ? [anchorIdx, currIdx] : [currIdx, anchorIdx];
        const rangeKeys = rows.slice(start, end + 1).map((r) => nodeKey(r.kind, r.id));
        setSelectedLayerKeys(rangeKeys);
        const itemIds = rows
          .slice(start, end + 1)
          .filter((r) => r.kind === 'item')
          .map((r) => r.id);
        setSelectedIds(itemIds);
        return;
      }
    }

    if (e.ctrlKey || e.metaKey) {
      const exists = selectedLayerKeys.includes(key);
      const next = exists
        ? selectedLayerKeys.filter((k) => k !== key)
        : [...selectedLayerKeys, key];
      setSelectedLayerKeys(next);
      const nextItemIds = next
        .map(parseNodeKey)
        .filter((r): r is LayerNodeRef => Boolean(r && r.kind === 'item'))
        .map((r) => r.id);
      setSelectedIds(nextItemIds);
      return;
    }

    // Standard single-click selection synced with canvas!
    if (row.kind === 'layer') {
      selectItem(null);
      setActiveLayer(row.id);
      setSelectedLayerKeys([key]);
    } else if (row.kind === 'item') {
      selectItem(row.id);
      setSelectedLayerKeys([key]);
    } else {
      // Folder (including Board Items): clear canvas item selection FIRST, then keep folder selected!
      selectItem(null);
      setSelectedLayerKeys([key]);
    }
  };

  const handleRowPointerDown = (row: FlattenedTreeRow, e: React.PointerEvent) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button, input')) return;
    const key = nodeKey(row.kind, row.id);
    const nodesToDrag: LayerNodeRef[] =
      selectedLayerKeys.includes(key) && selectedLayerKeys.length > 1
        ? selectedLayerKeys
            .map(parseNodeKey)
            .filter((r): r is LayerNodeRef => Boolean(r))
        : [{ kind: row.kind, id: row.id }];

    dragStartRef.current = {
      nodes: nodesToDrag,
      startX: e.clientX,
      startY: e.clientY,
      active: false,
    };
  };

  const beginRename = (row: FlattenedTreeRow) => {
    setRenamingKey(nodeKey(row.kind, row.id));
    setRenameDraft(getRowLabel(row));
  };

  const commitRename = (row: FlattenedTreeRow) => {
    const trimmed = renameDraft.trim();
    if (trimmed) {
      if (row.kind === 'folder') renameFolder(row.id, trimmed);
      else if (row.kind === 'layer') renameLayer(row.id, trimmed);
      else renameItem(row.id, trimmed);
    }
    setRenamingKey(null);
  };

  const selectedOpacity = primarySelectedRow
    ? primarySelectedRow.kind === 'folder'
      ? (primarySelectedRow.data as LayerFolder).opacity
      : primarySelectedRow.kind === 'layer'
        ? (primarySelectedRow.data as Layer).opacity
        : ((primarySelectedRow.data as CanvasItem).opacity ?? 1)
    : 1;

  const handleOpacityChange = (val: number) => {
    if (!primarySelectedRow) return;
    const norm = val / 100;
    if (primarySelectedRow.kind === 'folder') setFolderOpacity(primarySelectedRow.id, norm);
    else if (primarySelectedRow.kind === 'layer') setLayerOpacity(primarySelectedRow.id, norm);
    else setItemOpacity(primarySelectedRow.id, norm);
  };

  const handleDeleteNode = (kind: LayerNodeKind, id: string) => {
    if (kind === 'folder') deleteFolder(id);
    else if (kind === 'layer') deleteLayer(id);
    else deleteItem(id);
  };

  return (
    <div className="flex flex-col gap-2.5 h-full min-h-0 select-none">
      {/* Top Action Strip: + Sketch | + Folder | Delete Selected */}
      <div className="flex items-center justify-between gap-1">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={addLayer}
            className="px-2 py-1 rounded-lg text-[10px] font-semibold flex items-center gap-1 hover:opacity-85 transition-opacity"
            style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
            title="New Sketch Layer"
          >
            <Plus size={11} />
            <span>Sketch</span>
          </button>
          <button
            type="button"
            onClick={() => addFolder()}
            className="px-2 py-1 rounded-lg text-[10px] font-semibold flex items-center gap-1 border hover:opacity-85 transition-opacity"
            style={{
              background: 'var(--bg-canvas)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-main)',
            }}
            title="New Layer Folder"
          >
            <FolderPlus size={11} />
            <span>Folder</span>
          </button>
        </div>

        <div className="flex items-center gap-1">
          {primarySelectedRow && (
            <button
              type="button"
              disabled={primarySelectedRow.kind === 'layer' && layers.length <= 1}
              onClick={() => handleDeleteNode(primarySelectedRow.kind, primarySelectedRow.id)}
              className="w-6 h-6 rounded-lg border flex items-center justify-center hover:text-red-500 hover:border-red-300 disabled:opacity-35 transition-colors"
              style={{
                background: 'var(--bg-canvas)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-muted)',
              }}
              title={
                primarySelectedRow.kind === 'layer' && layers.length <= 1
                  ? 'Keep at least 1 sketch layer'
                  : `Delete "${getRowLabel(primarySelectedRow)}"`
              }
            >
              <Trash2 size={11} />
            </button>
          )}
          <span
            className="text-[10px] px-1.5 py-0.5 rounded-full font-mono"
            style={{ background: 'var(--bg-canvas)', color: 'var(--text-muted)' }}
            title="Drag rows to reorder or drop into folders/frames • Ctrl+G to group"
          >
            {rows.length}
          </span>
        </div>
      </div>

      {/* Shared CSP-style Blend Mode, Clip, Alpha Lock & Opacity Controls */}
      {primarySelectedRow && (
        <div
          className="px-2.5 py-2 rounded-xl border flex flex-col gap-1.5 shrink-0"
          style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
        >
          {primarySelectedRow.kind === 'layer' && (() => {
            const selLayer = primarySelectedRow.data as Layer;
            return (
              <div className="flex items-center gap-1">
                <select
                  value={selLayer.blendMode ?? 'normal'}
                  onChange={(e) =>
                    setLayerBlendMode(selLayer.id, e.target.value as LayerBlendMode)
                  }
                  className="flex-1 min-w-0 px-1.5 py-1 rounded-lg border text-[10px] font-semibold outline-none cursor-pointer"
                  style={{
                    background: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-main)',
                  }}
                  title="Layer Blend Mode"
                >
                  {BLEND_MODE_OPTIONS.map((bm) => (
                    <option key={bm.id} value={bm.id}>
                      {bm.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => toggleLayerClipBelow(selLayer.id)}
                  className="px-1.5 py-1 rounded-lg border text-[9px] font-bold flex items-center gap-0.5 shrink-0 transition-all"
                  style={{
                    background: selLayer.clippedToBelow ? 'var(--accent)' : 'var(--bg-surface)',
                    borderColor: selLayer.clippedToBelow ? 'var(--accent)' : 'var(--border-subtle)',
                    color: selLayer.clippedToBelow ? '#FFFFFF' : 'var(--text-muted)',
                  }}
                  title="Clip to Layer Below (Mask to layer underneath)"
                >
                  <CornerDownRight size={10} />
                  <span>Clip</span>
                </button>
                <button
                  type="button"
                  onClick={() => toggleLayerAlphaLock(selLayer.id)}
                  className="px-1.5 py-1 rounded-lg border text-[9px] font-bold flex items-center gap-0.5 shrink-0 transition-all"
                  style={{
                    background: selLayer.alphaLock ? 'var(--accent)' : 'var(--bg-surface)',
                    borderColor: selLayer.alphaLock ? 'var(--accent)' : 'var(--border-subtle)',
                    color: selLayer.alphaLock ? '#FFFFFF' : 'var(--text-muted)',
                  }}
                  title="Alpha Lock (Lock transparent pixels on this layer)"
                >
                  <Grid2x2 size={10} />
                  <span>Alpha</span>
                </button>
              </div>
            );
          })()}
          <div className="flex items-center justify-between text-[10px]">
            <span className="truncate max-w-[145px] font-medium" style={{ color: 'var(--text-muted)' }}>
              {getRowLabel(primarySelectedRow)}
            </span>
            <span className="font-mono font-semibold" style={{ color: 'var(--text-main)' }}>
              {Math.round(selectedOpacity * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(selectedOpacity * 100)}
            onChange={(e) => handleOpacityChange(Number(e.target.value))}
            className="w-full accent-[var(--accent)] h-1.5 cursor-pointer"
          />
        </div>
      )}

      {/* CSP Layer Hierarchy Tree (Drag to reorder, drop onto folders to nest!) */}
      <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-0.5 pr-0.5">
        {rows.map((row) => {
          const key = nodeKey(row.kind, row.id);
          const isSelected =
            selectedLayerKeys.includes(key) ||
            (row.kind === 'item' && selectedIds.includes(row.id));
          const isActiveSketch = row.kind === 'layer' && row.id === activeLayerId;
          const isBeingDragged = Boolean(
            draggingNodes?.some((d) => d.kind === row.kind && d.id === row.id)
          );
          const isDropAbove =
            dropTarget?.target.kind === row.kind &&
            dropTarget?.target.id === row.id &&
            dropTarget.position === 'above';
          const isDropBelow =
            dropTarget?.target.kind === row.kind &&
            dropTarget?.target.id === row.id &&
            dropTarget.position === 'below';
          const isDropInside =
            dropTarget?.target.kind === row.kind &&
            dropTarget?.target.id === row.id &&
            dropTarget.position === 'inside';

          const isVisibleSelf =
            row.kind === 'folder'
              ? (row.data as LayerFolder).visible
              : row.kind === 'layer'
                ? (row.data as Layer).visible
                : (row.data as CanvasItem).visible !== false;

          const isLockedSelf =
            row.kind === 'folder'
              ? Boolean((row.data as LayerFolder).locked)
              : row.kind === 'layer'
                ? Boolean((row.data as Layer).locked)
                : Boolean((row.data as CanvasItem).locked);

          const ownOpacity =
            row.kind === 'folder'
              ? (row.data as LayerFolder).opacity
              : row.kind === 'layer'
                ? (row.data as Layer).opacity
                : ((row.data as CanvasItem).opacity ?? 1);

          return (
            <div
              key={key}
              ref={(el) => {
                if (el) rowRefs.current.set(key, el);
                else rowRefs.current.delete(key);
              }}
              onClick={(e) => handleRowClick(row, e)}
              onDoubleClick={(e) => {
                e.stopPropagation();
                beginRename(row);
              }}
              onPointerDown={(e) => handleRowPointerDown(row, e)}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (!selectedLayerKeys.includes(key)) {
                  setSelectedLayerKeys([key]);
                }
                setContextMenu({ x: e.clientX, y: e.clientY, row });
              }}
              className="group relative flex items-center gap-1.5 py-1.5 px-1.5 rounded-lg cursor-grab active:cursor-grabbing transition-colors touch-none"
              style={{
                paddingLeft: `${6 + row.depth * 14}px`,
                background: isDropInside
                  ? 'var(--accent-soft)'
                  : isSelected || isActiveSketch
                    ? 'var(--accent-soft)'
                    : 'transparent',
                boxShadow: isDropInside
                  ? 'inset 0 0 0 1.5px var(--accent)'
                  : isActiveSketch
                    ? 'inset 2px 0 0 var(--accent)'
                    : 'none',
                opacity: isBeingDragged ? 0.35 : 1,
              }}
            >
              {/* Pink Drop Insertion Indicator Line */}
              {isDropAbove && (
                <div
                  className="absolute left-1 right-1 -top-[1px] h-[2px] rounded-full pointer-events-none z-20"
                  style={{ background: 'var(--accent)' }}
                />
              )}
              {isDropBelow && (
                <div
                  className="absolute left-1 right-1 -bottom-[1px] h-[2px] rounded-full pointer-events-none z-20"
                  style={{ background: 'var(--accent)' }}
                />
              )}

              {/* Eye Visibility Toggle */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (row.kind === 'folder') toggleFolderVisibility(row.id);
                  else if (row.kind === 'layer') toggleLayerVisibility(row.id);
                  else toggleItemVisibility(row.id);
                }}
                className="p-0.5 rounded hover:opacity-80 shrink-0"
                style={{
                  color: isVisibleSelf
                    ? row.effectiveVisible
                      ? 'var(--accent)'
                      : 'var(--text-muted)'
                    : 'var(--text-muted)',
                  opacity: isVisibleSelf ? (row.effectiveVisible ? 1 : 0.45) : 0.4,
                }}
                title={isVisibleSelf ? 'Hide' : 'Show'}
              >
                {isVisibleSelf ? <Eye size={12} /> : <EyeOff size={12} />}
              </button>

              {/* Folder or Artboard Frame Collapse Chevron */}
              {row.kind === 'folder' && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleFolderCollapsed(row.id);
                  }}
                  className="p-0.5 -ml-0.5 rounded hover:opacity-80 shrink-0"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {(row.data as LayerFolder).collapsed ? (
                    <ChevronRight size={12} />
                  ) : (
                    <ChevronDown size={12} />
                  )}
                </button>
              )}
              {row.kind === 'item' && (row.data as CanvasItem).type === 'frame' && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleFrameCollapsed(row.id);
                  }}
                  className="p-0.5 -ml-0.5 rounded hover:opacity-80 shrink-0"
                  style={{ color: 'var(--accent)' }}
                  title="Expand / collapse Frame contents"
                >
                  {(row.data as { collapsed?: boolean }).collapsed ? (
                    <ChevronRight size={12} />
                  ) : (
                    <ChevronDown size={12} />
                  )}
                </button>
              )}

              {/* Clipped to Layer Below CSP indicator arrow */}
              {row.kind === 'layer' && (row.data as Layer).clippedToBelow && (
                <span
                  className="shrink-0 flex items-center"
                  style={{ color: '#E5486D' }}
                  title="Clipped to Layer Below"
                >
                  <CornerDownRight size={11} />
                </span>
              )}

              {/* Row Kind Icon */}
              <span
                className="shrink-0"
                style={{
                  color:
                    row.kind === 'layer' ||
                    row.kind === 'folder' ||
                    (row.kind === 'item' && (row.data as CanvasItem).type === 'frame')
                      ? 'var(--accent)'
                      : 'var(--text-muted)',
                }}
              >
                {row.kind === 'folder' ? (
                  (row.data as LayerFolder).collapsed ? (
                    <Folder size={13} />
                  ) : (
                    <FolderOpen size={13} />
                  )
                ) : row.kind === 'layer' ? (
                  <PenTool size={12} />
                ) : (
                  getItemIcon(row.data as CanvasItem)
                )}
              </span>

              {/* Row Name (Double-click to inline rename) */}
              {renamingKey === key ? (
                <input
                  type="text"
                  autoFocus
                  value={renameDraft}
                  onChange={(e) => setRenameDraft(e.target.value)}
                  onBlur={() => commitRename(row)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitRename(row);
                    if (e.key === 'Escape') setRenamingKey(null);
                  }}
                  onClick={(e) => e.stopPropagation()}
                  className="flex-1 min-w-0 text-[11px] font-medium px-1 py-0.5 rounded border outline-none"
                  style={{
                    background: 'var(--bg-surface)',
                    borderColor: 'var(--accent)',
                    color: 'var(--text-main)',
                  }}
                />
              ) : (
                <span
                  className={`flex-1 min-w-0 text-[11px] truncate ${
                    row.kind === 'folder' ||
                    isActiveSketch ||
                    (row.kind === 'item' && (row.data as CanvasItem).type === 'frame')
                      ? 'font-semibold'
                      : 'font-medium'
                  }`}
                  style={{
                    color: 'var(--text-main)',
                    opacity: row.effectiveVisible ? 1 : 0.45,
                  }}
                >
                  {getRowLabel(row)}
                </span>
              )}

              {/* Quick "+ Layer" button on Artboard Frame rows */}
              {row.kind === 'item' && (row.data as CanvasItem).type === 'frame' && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    addLayerToFrame(row.id);
                  }}
                  className="px-1.5 py-0.5 rounded-md text-[9px] font-bold flex items-center gap-0.5 shrink-0 hover:opacity-85"
                  style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                  title="Add clipped sketch layer inside this Frame"
                >
                  <Plus size={9} />
                  <span>Layer</span>
                </button>
              )}

              {/* Clipped Frame indicator badge on Sketch Layers inside a Frame */}
              {row.kind === 'layer' && (row.data as Layer).frameId && (
                <span
                  className="text-[8px] font-bold px-1 py-0.5 rounded shrink-0"
                  style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                  title="Clipped to Artboard Frame"
                >
                  Clip
                </span>
              )}

              {/* Alpha Lock & Blend Mode badges on Sketch Layers */}
              {row.kind === 'layer' && (row.data as Layer).alphaLock && (
                <span
                  className="text-[8px] font-bold px-1 py-0.5 rounded shrink-0 flex items-center gap-0.5"
                  style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                  title="Alpha Lock ON"
                >
                  <Grid2x2 size={8} />
                </span>
              )}
              {row.kind === 'layer' &&
                (row.data as Layer).blendMode &&
                (row.data as Layer).blendMode !== 'normal' && (
                  <span
                    className="text-[8px] font-bold px-1 py-0.5 rounded shrink-0"
                    style={{ background: 'var(--bg-canvas)', color: 'var(--accent)' }}
                    title={`Blend Mode: ${(row.data as Layer).blendMode}`}
                  >
                    {BLEND_MODE_OPTIONS.find((b) => b.id === (row.data as Layer).blendMode)?.short ||
                      (row.data as Layer).blendMode}
                  </span>
                )}

              {/* Subtle Opacity Pill when < 100% */}
              {ownOpacity < 0.995 && (
                <span
                  className="text-[9px] font-mono px-1 rounded shrink-0"
                  style={{ background: 'var(--bg-canvas)', color: 'var(--text-muted)' }}
                >
                  {Math.round(ownOpacity * 100)}%
                </span>
              )}

              {/* Quick 1-click Delete on Hover */}
              {!(row.kind === 'layer' && layers.length <= 1) && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteNode(row.kind, row.id);
                  }}
                  className="p-0.5 rounded opacity-0 group-hover:opacity-75 hover:!opacity-100 hover:text-red-500 shrink-0 transition-opacity"
                  style={{ color: 'var(--text-muted)' }}
                  title={`Delete "${getRowLabel(row)}"`}
                >
                  <Trash2 size={11} />
                </button>
              )}

              {/* Lock Toggle (visible if locked or on row hover) */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (row.kind === 'folder') toggleFolderLock(row.id);
                  else if (row.kind === 'layer') toggleLayerLock(row.id);
                  else toggleItemLock(row.id);
                }}
                className={`p-0.5 rounded shrink-0 transition-opacity ${
                  isLockedSelf ? 'opacity-100' : 'opacity-0 group-hover:opacity-65 hover:!opacity-100'
                }`}
                style={{ color: isLockedSelf ? 'var(--accent)' : 'var(--text-muted)' }}
                title={isLockedSelf ? 'Unlock' : 'Lock'}
              >
                {isLockedSelf ? <Lock size={11} /> : <Unlock size={11} />}
              </button>
            </div>
          );
        })}
      </div>

      {/* Footer Hint */}
      <div
        className="text-[10px] pt-1.5 border-t flex items-center justify-between shrink-0"
        style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
      >
        <span>Drag to reorder • Right-click row</span>
        <span className="font-mono">Ctrl+G</span>
      </div>

      {/* Floating Drag Ghost Chip */}
      {draggingNodes && dragGhostPos && (
        <div
          className="fixed z-[90] pointer-events-none px-2.5 py-1 rounded-xl text-[11px] font-semibold text-white shadow-xl flex items-center gap-1.5"
          style={{
            left: dragGhostPos.x + 14,
            top: dragGhostPos.y - 12,
            background: 'var(--accent)',
          }}
        >
          <Layers size={11} />
          <span>
            {draggingNodes.length > 1 ? `Moving ${draggingNodes.length} layers` : 'Moving layer'}
          </span>
        </div>
      )}

      {/* CSP Right-Click Layer Context Menu */}
      {contextMenu && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="fixed z-[95] w-44 glass-panel rounded-xl p-1 shadow-2xl border flex flex-col gap-0.5 text-xs"
          style={{
            left: Math.min(contextMenu.x, window.innerWidth - 190),
            top: Math.min(contextMenu.y, window.innerHeight - 230),
            background: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <button
            type="button"
            onClick={() => {
              beginRename(contextMenu.row);
              setContextMenu(null);
            }}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-black/5 text-left"
          >
            <Pencil size={12} />
            <span>Rename</span>
          </button>

          {contextMenu.row.kind !== 'folder' && (
            <button
              type="button"
              onClick={() => {
                duplicateLayerNode(contextMenu.row.kind, contextMenu.row.id);
                setContextMenu(null);
              }}
              className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-black/5 text-left"
            >
              <Copy size={12} />
              <span>Duplicate</span>
            </button>
          )}

          {contextMenu.row.kind === 'layer' && (
            <button
              type="button"
              onClick={() => {
                mergeSketchLayerDown(contextMenu.row.id);
                setContextMenu(null);
              }}
              className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-black/5 text-left"
            >
              <Merge size={12} />
              <span>Merge Down</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              const refs =
                selectedLayerKeys.length > 0
                  ? selectedLayerKeys
                      .map(parseNodeKey)
                      .filter((r): r is LayerNodeRef => Boolean(r))
                  : [{ kind: contextMenu.row.kind, id: contextMenu.row.id }];
              groupNodesInFolder(refs);
              setContextMenu(null);
            }}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-black/5 text-left"
          >
            <FolderPlus size={12} />
            <span>Group in Folder</span>
          </button>

          {contextMenu.row.kind === 'folder' && (
            <button
              type="button"
              onClick={() => {
                ungroupFolder(contextMenu.row.id);
                setContextMenu(null);
              }}
              className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-black/5 text-left"
            >
              <Ungroup size={12} />
              <span>Ungroup Folder</span>
            </button>
          )}

          <div className="my-0.5 h-px" style={{ background: 'var(--border-subtle)' }} />

          <button
            type="button"
            disabled={contextMenu.row.kind === 'layer' && layers.length <= 1}
            onClick={() => {
              handleDeleteNode(contextMenu.row.kind, contextMenu.row.id);
              setContextMenu(null);
            }}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-red-500/10 text-red-500 disabled:opacity-35 text-left"
          >
            <Trash2 size={12} />
            <span>Delete</span>
          </button>
        </div>
      )}
    </div>
  );
};
