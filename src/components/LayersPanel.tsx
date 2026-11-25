import React from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronsDown,
  ChevronsUp,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Layers,
  Palette,
  PenTool,
  Plus,
  StickyNote,
  SwatchBook,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import { useCanvasStore } from '../store/useCanvasStore';
import type { CanvasItem, Layer } from '../types/canvas';

type UnifiedEntry =
  | { kind: 'layer'; z: number; data: Layer }
  | { kind: 'item'; z: number; data: CanvasItem };

function getItemDisplay(item: CanvasItem): { label: string; icon: React.ReactNode } {
  switch (item.type) {
    case 'image':
      return { label: item.name || 'Image', icon: <ImageIcon size={12} /> };
    case 'note':
      return { label: item.title || 'Sticky Note', icon: <StickyNote size={12} /> };
    case 'palette':
      return { label: item.title || 'Palette', icon: <Palette size={12} /> };
    case 'swatch':
      return { label: item.label || item.hex, icon: <SwatchBook size={12} /> };
    case 'text':
      return { label: item.content.slice(0, 22) || 'Text', icon: <Type size={12} /> };
  }
}

export const LayersPanel: React.FC = () => {
  const open = useCanvasStore((s) => s.layersPanelOpen);
  const layers = useCanvasStore((s) => s.layers);
  const items = useCanvasStore((s) => s.items);
  const activeLayerId = useCanvasStore((s) => s.activeLayerId);
  const selectedIds = useCanvasStore((s) => s.selectedIds);

  const toggleLayersPanel = useCanvasStore((s) => s.toggleLayersPanel);
  const addLayer = useCanvasStore((s) => s.addLayer);
  const deleteLayer = useCanvasStore((s) => s.deleteLayer);
  const deleteItem = useCanvasStore((s) => s.deleteItem);
  const setActiveLayer = useCanvasStore((s) => s.setActiveLayer);
  const selectItem = useCanvasStore((s) => s.selectItem);
  const toggleLayerVisibility = useCanvasStore((s) => s.toggleLayerVisibility);
  const toggleItemVisibility = useCanvasStore((s) => s.toggleItemVisibility);
  const setLayerOpacity = useCanvasStore((s) => s.setLayerOpacity);
  const renameLayer = useCanvasStore((s) => s.renameLayer);
  const reorderStackEntry = useCanvasStore((s) => s.reorderStackEntry);

  if (!open) return null;

  const activeLayer = layers.find((l) => l.id === activeLayerId) ?? layers[0];

  // Unified CSP + Figma/Canva layer stack sorted top-to-bottom (highest zIndex first)
  const unified: UnifiedEntry[] = [
    ...layers.map((data) => ({ kind: 'layer' as const, z: data.zIndex, data })),
    ...items.map((data) => ({ kind: 'item' as const, z: data.zIndex, data })),
  ].sort((a, b) => b.z - a.z);

  return (
    <aside
      onPointerDown={(e) => e.stopPropagation()}
      className="fixed right-4 top-16 z-40 w-72 glass-panel rounded-2xl p-3 flex flex-col gap-3 shadow-2xl max-h-[74vh]"
      style={{ background: 'var(--bg-surface)' }}
    >
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <Layers size={14} style={{ color: 'var(--accent)' }} />
          <span className="text-xs font-bold">Layers</span>
          <span
            className="text-[10px] px-1.5 py-0.5 rounded-full font-mono"
            style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            {unified.length}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={addLayer}
            className="px-2 py-1 rounded-lg text-[10px] font-semibold flex items-center gap-1 hover:opacity-80"
            style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
            title="New Sketch Layer"
          >
            <Plus size={12} />
            <span>Sketch</span>
          </button>
          <button
            type="button"
            onClick={toggleLayersPanel}
            className="p-1 rounded-lg hover:opacity-75"
            style={{ color: 'var(--text-muted)' }}
            title="Close Layers"
          >
            <X size={13} />
          </button>
        </div>
      </div>

      {/* Active Drawing Layer Opacity */}
      {activeLayer && (
        <div
          className="px-2.5 py-2 rounded-xl border flex flex-col gap-1"
          style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center justify-between text-[11px]">
            <span className="truncate max-w-[160px]" style={{ color: 'var(--text-muted)' }}>
              {activeLayer.name} Opacity
            </span>
            <span className="font-mono font-semibold">{Math.round(activeLayer.opacity * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(activeLayer.opacity * 100)}
            onChange={(e) => setLayerOpacity(activeLayer.id, Number(e.target.value) / 100)}
            className="w-full accent-[var(--accent)]"
          />
        </div>
      )}

      {/* Unified Layer Stack (Sketch Layers + Images, Notes, Palettes, Text, Swatches) */}
      <div className="flex-1 overflow-y-auto flex flex-col gap-1.5 pr-0.5">
        {unified.map((entry, idx) => {
          const isTop = idx === 0;
          const isBottom = idx === unified.length - 1;

          if (entry.kind === 'layer') {
            const layer = entry.data;
            const isActive = layer.id === activeLayerId;
            return (
              <div
                key={`layer-${layer.id}`}
                onClick={() => setActiveLayer(layer.id)}
                className="group flex items-center gap-1.5 p-2 rounded-xl border cursor-pointer transition-all"
                style={{
                  background: isActive ? 'var(--accent-soft)' : 'transparent',
                  borderColor: isActive ? 'var(--accent)' : 'var(--border-subtle)',
                }}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleLayerVisibility(layer.id);
                  }}
                  className="p-0.5 rounded hover:opacity-80 shrink-0"
                  style={{ color: layer.visible ? 'var(--accent)' : 'var(--text-muted)' }}
                  title={layer.visible ? 'Hide layer' : 'Show layer'}
                >
                  {layer.visible ? <Eye size={13} /> : <EyeOff size={13} />}
                </button>

                <span className="shrink-0" style={{ color: 'var(--accent)' }}>
                  <PenTool size={12} />
                </span>

                <input
                  type="text"
                  value={layer.name}
                  onChange={(e) => renameLayer(layer.id, e.target.value)}
                  onClick={(e) => e.stopPropagation()}
                  className="flex-1 min-w-0 bg-transparent text-xs font-semibold outline-none truncate"
                  style={{
                    color: 'var(--text-main)',
                    opacity: layer.visible ? 1 : 0.45,
                  }}
                />

                <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                  <button
                    type="button"
                    disabled={isTop}
                    onClick={(e) => {
                      e.stopPropagation();
                      reorderStackEntry('layer', layer.id, 'top');
                    }}
                    className="p-0.5 rounded disabled:opacity-25 hover:opacity-80"
                    style={{ color: 'var(--text-muted)' }}
                    title="Bring to Top"
                  >
                    <ChevronsUp size={12} />
                  </button>
                  <button
                    type="button"
                    disabled={isTop}
                    onClick={(e) => {
                      e.stopPropagation();
                      reorderStackEntry('layer', layer.id, 'up');
                    }}
                    className="p-0.5 rounded disabled:opacity-25 hover:opacity-80"
                    style={{ color: 'var(--text-muted)' }}
                    title="Move Up"
                  >
                    <ArrowUp size={12} />
                  </button>
                  <button
                    type="button"
                    disabled={isBottom}
                    onClick={(e) => {
                      e.stopPropagation();
                      reorderStackEntry('layer', layer.id, 'down');
                    }}
                    className="p-0.5 rounded disabled:opacity-25 hover:opacity-80"
                    style={{ color: 'var(--text-muted)' }}
                    title="Move Down"
                  >
                    <ArrowDown size={12} />
                  </button>
                  <button
                    type="button"
                    disabled={isBottom}
                    onClick={(e) => {
                      e.stopPropagation();
                      reorderStackEntry('layer', layer.id, 'bottom');
                    }}
                    className="p-0.5 rounded disabled:opacity-25 hover:opacity-80"
                    style={{ color: 'var(--text-muted)' }}
                    title="Send to Bottom"
                  >
                    <ChevronsDown size={12} />
                  </button>
                  {layers.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteLayer(layer.id);
                      }}
                      className="p-0.5 rounded hover:text-red-500"
                      style={{ color: 'var(--text-muted)' }}
                      title="Delete Layer"
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
              </div>
            );
          }

          // Canvas Item Layer Row (Image, Note, Palette, Swatch, Text)
          const item = entry.data;
          const isSelected = selectedIds.includes(item.id);
          const isVisible = item.visible !== false;
          const info = getItemDisplay(item);

          return (
            <div
              key={`item-${item.id}`}
              onClick={() => selectItem(item.id)}
              className="group flex items-center gap-1.5 p-2 rounded-xl border cursor-pointer transition-all"
              style={{
                background: isSelected ? 'var(--accent-soft)' : 'transparent',
                borderColor: isSelected ? 'var(--accent)' : 'var(--border-subtle)',
              }}
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleItemVisibility(item.id);
                }}
                className="p-0.5 rounded hover:opacity-80 shrink-0"
                style={{ color: isVisible ? 'var(--text-main)' : 'var(--text-muted)' }}
                title={isVisible ? 'Hide item' : 'Show item'}
              >
                {isVisible ? <Eye size={13} /> : <EyeOff size={13} />}
              </button>

              <span className="shrink-0" style={{ color: 'var(--text-muted)' }}>
                {info.icon}
              </span>

              <span
                className="flex-1 min-w-0 text-xs font-medium truncate"
                style={{
                  color: 'var(--text-main)',
                  opacity: isVisible ? 1 : 0.45,
                }}
              >
                {info.label}
              </span>

              <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                <button
                  type="button"
                  disabled={isTop}
                  onClick={(e) => {
                    e.stopPropagation();
                    reorderStackEntry('item', item.id, 'top');
                  }}
                  className="p-0.5 rounded disabled:opacity-25 hover:opacity-80"
                  style={{ color: 'var(--text-muted)' }}
                  title="Bring to Top"
                >
                  <ChevronsUp size={12} />
                </button>
                <button
                  type="button"
                  disabled={isTop}
                  onClick={(e) => {
                    e.stopPropagation();
                    reorderStackEntry('item', item.id, 'up');
                  }}
                  className="p-0.5 rounded disabled:opacity-25 hover:opacity-80"
                  style={{ color: 'var(--text-muted)' }}
                  title="Move Up"
                >
                  <ArrowUp size={12} />
                </button>
                <button
                  type="button"
                  disabled={isBottom}
                  onClick={(e) => {
                    e.stopPropagation();
                    reorderStackEntry('item', item.id, 'down');
                  }}
                  className="p-0.5 rounded disabled:opacity-25 hover:opacity-80"
                  style={{ color: 'var(--text-muted)' }}
                  title="Move Down"
                >
                  <ArrowDown size={12} />
                </button>
                <button
                  type="button"
                  disabled={isBottom}
                  onClick={(e) => {
                    e.stopPropagation();
                    reorderStackEntry('item', item.id, 'bottom');
                  }}
                  className="p-0.5 rounded disabled:opacity-25 hover:opacity-80"
                  style={{ color: 'var(--text-muted)' }}
                  title="Send to Bottom"
                >
                  <ChevronsDown size={12} />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteItem(item.id);
                  }}
                  className="p-0.5 rounded hover:text-red-500"
                  style={{ color: 'var(--text-muted)' }}
                  title="Delete Item"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
};
