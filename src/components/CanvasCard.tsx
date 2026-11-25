import React, { useRef } from 'react';
import { Trash2 } from 'lucide-react';
import { useCanvasStore } from '../store/useCanvasStore';
import type { CanvasItem } from '../types/canvas';

interface CanvasCardProps {
  item: CanvasItem;
  children: React.ReactNode;
  minWidth?: number;
  minHeight?: number;
  keepAspect?: boolean;
  style?: React.CSSProperties;
}

export const CanvasCard: React.FC<CanvasCardProps> = ({
  item,
  children,
  minWidth = 140,
  minHeight = 110,
  keepAspect = false,
  style,
}) => {
  const selectedIds = useCanvasStore((s) => s.selectedIds);
  const tool = useCanvasStore((s) => s.tool);
  const zoom = useCanvasStore((s) => s.viewport.zoom);
  const selectItem = useCanvasStore((s) => s.selectItem);
  const toggleSelectItem = useCanvasStore((s) => s.toggleSelectItem);
  const updateItem = useCanvasStore((s) => s.updateItem);
  const moveItems = useCanvasStore((s) => s.moveItems);
  const deleteItem = useCanvasStore((s) => s.deleteItem);
  const bringToFront = useCanvasStore((s) => s.bringToFront);
  const pushHistory = useCanvasStore((s) => s.pushHistory);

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

  const handleDragStart = (e: React.PointerEvent) => {
    if (tool !== 'select') return;
    const target = e.target as HTMLElement;
    if (target.closest('input, textarea, button, label, [data-no-drag="true"]')) {
      e.stopPropagation();
      if (!isSelected) selectItem(item.id);
      bringToFront(item.id);
      return;
    }

    e.stopPropagation();

    if (e.shiftKey) {
      toggleSelectItem(item.id);
      return;
    }

    // If this card is already part of a multi-selection, keep the group selected so we can drag all of them together!
    const currentSelected = isSelected ? selectedIds : [item.id];
    if (!isSelected) {
      selectItem(item.id);
    }
    bringToFront(item.id);

    const allItems = useCanvasStore.getState().items;
    const origins: Record<string, { x: number; y: number }> = {};
    for (const id of currentSelected) {
      const found = allItems.find((it) => it.id === id);
      if (found) origins[id] = { x: found.x, y: found.y };
    }

    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origins,
      saved: false,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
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
  };

  const handleDragEnd = () => {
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

  return (
    <div
      onPointerDown={handleDragStart}
      onPointerMove={handleDragMove}
      onPointerUp={handleDragEnd}
      onPointerCancel={handleDragEnd}
      className={`canvas-card absolute rounded-2xl select-none transition-shadow ${
        isDrawingTool ? 'pointer-events-none' : 'cursor-grab active:cursor-grabbing'
      }`}
      style={{
        left: item.x,
        top: item.y,
        width: item.width,
        height: item.height,
        zIndex: item.zIndex,
        outline: isSelected ? '2px solid var(--accent)' : 'none',
        outlineOffset: '2px',
        ...style,
      }}
    >
      {children}

      {isSingleSelected && tool === 'select' && (
        <>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              deleteItem(item.id);
            }}
            className="absolute -top-3 -right-3 w-7 h-7 rounded-full flex items-center justify-center text-white shadow-md hover:scale-105 transition-transform"
            style={{ background: 'var(--accent)' }}
            title="Delete item (Del)"
          >
            <Trash2 size={13} />
          </button>

          <div
            onPointerDown={handleResizeStart}
            onPointerMove={handleResizeMove}
            onPointerUp={handleResizeEnd}
            onPointerCancel={handleResizeEnd}
            className="absolute -bottom-2 -right-2 w-4 h-4 rounded-full border-2 cursor-nwse-resize shadow"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--accent)' }}
            title="Drag to resize"
          />
        </>
      )}
    </div>
  );
};
