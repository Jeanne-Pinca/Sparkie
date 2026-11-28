import React, { useRef } from 'react';
import { RotateCw, Trash2 } from 'lucide-react';
import { useCanvasStore } from '../store/useCanvasStore';
import type { CanvasItem } from '../types/canvas';

interface CanvasCardProps {
  item: CanvasItem;
  children: React.ReactNode;
  minWidth?: number;
  minHeight?: number;
  keepAspect?: boolean;
  style?: React.CSSProperties;
  onCardDragMove?: (x: number, y: number) => void;
  onCardDragEnd?: (x: number, y: number) => void;
}

export const CanvasCard: React.FC<CanvasCardProps> = ({
  item,
  children,
  minWidth = 140,
  minHeight = 110,
  keepAspect = false,
  style,
  onCardDragMove,
  onCardDragEnd,
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const selectedIds = useCanvasStore((s) => s.selectedIds);
  const folders = useCanvasStore((s) => s.folders);
  const tool = useCanvasStore((s) => s.tool);
  const zoom = useCanvasStore((s) => s.viewport.zoom);
  const selectItem = useCanvasStore((s) => s.selectItem);
  const toggleSelectItem = useCanvasStore((s) => s.toggleSelectItem);
  const updateItem = useCanvasStore((s) => s.updateItem);
  const moveItems = useCanvasStore((s) => s.moveItems);
  const deleteItem = useCanvasStore((s) => s.deleteItem);
  const pushHistory = useCanvasStore((s) => s.pushHistory);

  // Compute inherited opacity & lock from ancestor folders
  let effectiveOpacity = item.opacity ?? 1;
  let effectiveLocked = Boolean(item.locked);
  let currParent = item.parentId ?? null;
  const visited = new Set<string>();
  while (currParent && !visited.has(currParent)) {
    visited.add(currParent);
    const folder = folders.find((f) => f.id === currParent);
    if (!folder) break;
    effectiveOpacity *= folder.opacity ?? 1;
    if (folder.locked) effectiveLocked = true;
    currParent = folder.parentId ?? null;
  }

  const isSelected = selectedIds.includes(item.id);
  const isSingleSelected = isSelected && selectedIds.length === 1;
  const isDrawingTool = tool !== 'select' && tool !== 'hand';

  const dragRef = useRef<{
    startX: number;
    startY: number;
    origins: Record<string, { x: number; y: number }>;
    saved: boolean;
  } | null>(null);

  const resizeRef = useRef<{
    startX: number;
    startY: number;
    origW: number;
    origH: number;
    saved: boolean;
  } | null>(null);

  const rotateRef = useRef<{
    centerX: number;
    centerY: number;
    startAngle: number;
    origRotation: number;
    saved: boolean;
  } | null>(null);

  const beginDrag = (e: React.PointerEvent) => {
    e.stopPropagation();
    // Blur any focused input/textarea so canvas shortcuts (Backspace, Ctrl+T, F, etc.) work immediately on this card!
    (document.activeElement as HTMLElement | null)?.blur?.();

    if (e.shiftKey) {
      toggleSelectItem(item.id);
      return;
    }

    const currentSelected = isSelected ? selectedIds : [item.id];
    if (!isSelected) {
      selectItem(item.id);
    }

    if (effectiveLocked) return;

    const allItems = useCanvasStore.getState().items;
    const origins: Record<string, { x: number; y: number }> = {};
    for (const id of currentSelected) {
      const found = allItems.find((it) => it.id === id);
      if (found && !found.locked) origins[id] = { x: found.x, y: found.y };
    }

    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origins,
      saved: false,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handleDragStart = (e: React.PointerEvent) => {
    if (tool !== 'select' || e.altKey) return;
    const target = e.target as HTMLElement;
    if (target.closest('input, textarea, button, label, [data-no-drag="true"]')) {
      e.stopPropagation();
      if (!isSelected) selectItem(item.id);
      return;
    }
    beginDrag(e);
  };

  const handleEdgeDragStart = (e: React.PointerEvent) => {
    if (tool !== 'select' || e.altKey) return;
    beginDrag(e);
  };

  const handleDragMove = (e: React.PointerEvent) => {
    if (!dragRef.current) return;
    e.stopPropagation();
    const dx = (e.clientX - dragRef.current.startX) / zoom;
    const dy = (e.clientY - dragRef.current.startY) / zoom;
    if (!dragRef.current.saved && (Math.abs(dx) > 1 || Math.abs(dy) > 1)) {
      pushHistory();
      dragRef.current.saved = true;
    }
    const nextPositions: Record<string, { x: number; y: number }> = {};
    for (const [id, orig] of Object.entries(dragRef.current.origins)) {
      nextPositions[id] = { x: orig.x + dx, y: orig.y + dy };
    }
    moveItems(nextPositions);
    const selfNext = nextPositions[item.id];
    if (selfNext && onCardDragMove) {
      onCardDragMove(selfNext.x, selfNext.y);
    }
  };

  const handleDragEnd = () => {
    if (dragRef.current && onCardDragEnd) {
      const latest = useCanvasStore.getState().items.find((it) => it.id === item.id);
      if (latest) onCardDragEnd(latest.x, latest.y);
    }
    dragRef.current = null;
  };

  const handleResizeStart = (e: React.PointerEvent) => {
    e.stopPropagation();
    selectItem(item.id);
    resizeRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origW: item.width,
      origH: item.height,
      saved: false,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handleResizeMove = (e: React.PointerEvent) => {
    if (!resizeRef.current) return;
    e.stopPropagation();
    const dx = (e.clientX - resizeRef.current.startX) / zoom;
    const dy = (e.clientY - resizeRef.current.startY) / zoom;
    if (!resizeRef.current.saved && (Math.abs(dx) > 1 || Math.abs(dy) > 1)) {
      pushHistory();
      resizeRef.current.saved = true;
    }
    const nextW = Math.max(minWidth, resizeRef.current.origW + dx);
    const nextH = keepAspect
      ? Math.max(minHeight, (nextW / resizeRef.current.origW) * resizeRef.current.origH)
      : Math.max(minHeight, resizeRef.current.origH + dy);
    updateItem(item.id, { width: nextW, height: nextH });
  };

  const handleResizeEnd = () => {
    resizeRef.current = null;
  };

  const handleRotateStart = (e: React.PointerEvent) => {
    e.stopPropagation();
    selectItem(item.id);
    const rect = cardRef.current?.getBoundingClientRect();
    if (!rect) return;
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const startAngle = Math.atan2(e.clientY - centerY, e.clientX - centerX);
    rotateRef.current = {
      centerX,
      centerY,
      startAngle,
      origRotation: item.rotation ?? 0,
      saved: false,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handleRotateMove = (e: React.PointerEvent) => {
    if (!rotateRef.current) return;
    e.stopPropagation();
    const angle = Math.atan2(
      e.clientY - rotateRef.current.centerY,
      e.clientX - rotateRef.current.centerX
    );
    const deltaDeg = ((angle - rotateRef.current.startAngle) * 180) / Math.PI;
    if (!rotateRef.current.saved && Math.abs(deltaDeg) > 1) {
      pushHistory();
      rotateRef.current.saved = true;
    }
    let nextRot = rotateRef.current.origRotation + deltaDeg;
    if (e.shiftKey) {
      nextRot = Math.round(nextRot / 15) * 15;
    }
    updateItem(item.id, { rotation: Math.round(nextRot) });
  };

  const handleRotateEnd = () => {
    rotateRef.current = null;
  };

  return (
    <div
      ref={cardRef}
      onPointerDown={handleDragStart}
      onPointerMove={handleDragMove}
      onPointerUp={handleDragEnd}
      onPointerCancel={handleDragEnd}
      className={`canvas-card absolute rounded-2xl select-none touch-none transition-shadow ${
        isDrawingTool
          ? 'pointer-events-none'
          : effectiveLocked
            ? 'pointer-events-auto cursor-default'
            : 'pointer-events-auto cursor-grab active:cursor-grabbing'
      }`}
      style={{
        left: item.x,
        top: item.y,
        width: item.width,
        height: item.height,
        zIndex: item.zIndex,
        opacity: effectiveOpacity,
        transform: item.rotation ? `rotate(${item.rotation}deg)` : undefined,
        outline: isSelected ? '2px solid var(--accent)' : 'none',
        outlineOffset: '2px',
        ...style,
      }}
    >
      {children}

      {/* Invisible Edge-Drag Hit Strips around all 4 edges so every card is easily movable by its edge */}
      {tool === 'select' && (
        <>
          <div
            onPointerDown={handleEdgeDragStart}
            onPointerMove={handleDragMove}
            onPointerUp={handleDragEnd}
            onPointerCancel={handleDragEnd}
            className="absolute -top-1.5 left-3 right-3 h-3 cursor-grab active:cursor-grabbing z-20"
          />
          <div
            onPointerDown={handleEdgeDragStart}
            onPointerMove={handleDragMove}
            onPointerUp={handleDragEnd}
            onPointerCancel={handleDragEnd}
            className="absolute -bottom-1.5 left-3 right-3 h-3 cursor-grab active:cursor-grabbing z-20"
          />
          <div
            onPointerDown={handleEdgeDragStart}
            onPointerMove={handleDragMove}
            onPointerUp={handleDragEnd}
            onPointerCancel={handleDragEnd}
            className="absolute top-3 bottom-3 -left-1.5 w-3 cursor-grab active:cursor-grabbing z-20"
          />
          <div
            onPointerDown={handleEdgeDragStart}
            onPointerMove={handleDragMove}
            onPointerUp={handleDragEnd}
            onPointerCancel={handleDragEnd}
            className="absolute top-3 bottom-3 -right-1.5 w-3 cursor-grab active:cursor-grabbing z-20"
          />
        </>
      )}

      {isSingleSelected && tool === 'select' && (
        <>
          {/* Corner Rotate Handle (Top-Left) */}
          <div
            onPointerDown={handleRotateStart}
            onPointerMove={handleRotateMove}
            onPointerUp={handleRotateEnd}
            onPointerCancel={handleRotateEnd}
            className="absolute -top-3 -left-3 w-7 h-7 rounded-full border-2 flex items-center justify-center shadow-md cursor-grab active:cursor-grabbing touch-none z-30 hover:scale-105 transition-transform"
            style={{
              background: 'var(--bg-surface)',
              borderColor: 'var(--accent)',
              color: 'var(--accent)',
            }}
            title="Drag to rotate (hold Shift to snap 15°)"
          >
            <RotateCw size={12} />
          </div>

          {/* Delete Button (Top-Right) */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              deleteItem(item.id);
            }}
            className="absolute -top-3 -right-3 w-7 h-7 rounded-full flex items-center justify-center text-white shadow-md hover:scale-105 transition-transform z-30"
            style={{ background: 'var(--accent)' }}
            title="Delete item (Del)"
          >
            <Trash2 size={13} />
          </button>

          {/* Corner Resize Handle (Bottom-Right) */}
          <div
            onPointerDown={handleResizeStart}
            onPointerMove={handleResizeMove}
            onPointerUp={handleResizeEnd}
            onPointerCancel={handleResizeEnd}
            className="absolute -bottom-2 -right-2 w-4 h-4 rounded-full border-2 cursor-nwse-resize touch-none shadow z-30"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--accent)' }}
            title="Drag to resize"
          />
        </>
      )}
    </div>
  );
};
