import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Copy, GripHorizontal, GripVertical, Pipette, Plus, X } from 'lucide-react';
import { CanvasCard } from './CanvasCard';
import { isFreshItem, useCanvasStore } from '../store/useCanvasStore';
import { getColorName } from '../utils/colorNames';
import type { ColorSwatch, PaletteItem } from '../types/canvas';

interface SwatchDragState {
  swatch: ColorSwatch;
  index: number;
  clientX: number;
  clientY: number;
  poppedOut: boolean;
}

const POP_OUT_THRESHOLD_PX = 24;

/** Builds a squishy, organic metaball/taffy SVG bridge that curves & bends with mouse Y motion */
function buildGooeyBridgePath(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  maxStretch = 180
): string | null {
  const dx = bx - ax;
  const dy = by - ay;
  const dist = Math.hypot(dx, dy);
  if (dist < 6 || dist > maxStretch) return null;
  const nx = -dy / dist;
  const ny = dx / dist;
  const stretch = Math.min(1, dist / maxStretch);
  const rA = 20 * (1 - stretch * 0.3);
  const rB = 15 * (1 - stretch * 0.35);

  // Add organic Y-axis bend & gentle gravity/elastic sag so the taffy curves fluidly instead of looking stiff!
  const bendY = Math.max(-28, Math.min(28, dy * 0.24)) + Math.min(10, dist * 0.06);
  const mx = (ax + bx) * 0.5;
  const my = (ay + by) * 0.5 + bendY;
  const pinch = Math.max(2.2, 11.5 * (1 - stretch * 0.84));

  const a1x = ax + nx * rA, a1y = ay + ny * rA;
  const a2x = ax - nx * rA, a2y = ay - ny * rA;
  const b1x = bx + nx * rB, b1y = by + ny * rB;
  const b2x = bx - nx * rB, b2y = by - ny * rB;
  const m1x = mx + nx * pinch, m1y = my + ny * pinch;
  const m2x = mx - nx * pinch, m2y = my - ny * pinch;

  // Smooth cubic curves with tangents angled out from the palette edge for a juicy liquid pull
  const c1x = ax + dx * 0.25;
  const c2x = ax + dx * 0.75;
  return [
    `M ${a1x} ${a1y}`,
    `C ${c1x} ${a1y}, ${m1x - dx * 0.12} ${m1y}, ${m1x} ${m1y}`,
    `C ${m1x + dx * 0.12} ${m1y}, ${c2x} ${b1y}, ${b1x} ${b1y}`,
    `L ${b2x} ${b2y}`,
    `C ${c2x} ${b2y}, ${m2x + dx * 0.12} ${m2y}, ${m2x} ${m2y}`,
    `C ${m2x - dx * 0.12} ${m2y}, ${c1x} ${a2y}, ${a2x} ${a2y}`,
    'Z',
  ].join(' ');
}

export const PaletteCard: React.FC<{ item: PaletteItem }> = ({ item }) => {
  const cardBodyRef = useRef<HTMLDivElement>(null);
  const rowRefs = useRef<(HTMLDivElement | null)[]>([]);
  const dragRef = useRef<SwatchDragState | null>(null);
  const historyPushedRef = useRef(false);

  const dockTargetPaletteId = useCanvasStore((s) => s.dockTargetPaletteId);
  const dockInsertIndex = useCanvasStore((s) => s.dockInsertIndex);
  const dockPullState = useCanvasStore((s) => s.dockPullState);
  const updateItem = useCanvasStore((s) => s.updateItem);
  const addSwatchCard = useCanvasStore((s) => s.addSwatchCard);
  const pushHistory = useCanvasStore((s) => s.pushHistory);
  const startEyedropper = useCanvasStore((s) => s.startEyedropper);
  const showToast = useCanvasStore((s) => s.showToast);

  const [dragUI, setDragUI] = useState<SwatchDragState | null>(null);
  const [nudgeKey, setNudgeKey] = useState(0);
  const prevSwatchCountRef = useRef(item.swatches.length);

  useEffect(() => {
    if (item.swatches.length !== prevSwatchCountRef.current) {
      prevSwatchCountRef.current = item.swatches.length;
      setNudgeKey((k) => k + 1);
    }
  }, [item.swatches.length]);

  // Staggered cascade animation ONLY for freshly extracted/created palettes
  const isFreshPaletteRef = useRef<boolean | null>(null);
  if (isFreshPaletteRef.current === null) {
    isFreshPaletteRef.current = isFreshItem(item.id);
  }

  const isDockTarget = dockTargetPaletteId === item.id;

  const copyHex = (hex: string) => {
    navigator.clipboard?.writeText(hex).catch(() => {});
    showToast(`Copied ${hex}`);
  };

  const updateSwatch = (swatchId: string, patch: Partial<ColorSwatch>) => {
    const next = item.swatches.map((sw) =>
      sw.id === swatchId
        ? { ...sw, ...patch, hex: patch.hex ? patch.hex.toUpperCase() : sw.hex }
        : sw
    );
    updateItem(item.id, { swatches: next });
  };

  const addSwatch = (hex = '#F4A2B8') => {
    pushHistory();
    const next = [
      ...item.swatches,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        hex,
        label: getColorName(hex),
      },
    ];
    updateItem(item.id, {
      swatches: next,
      height: Math.max(item.height, 114 + next.length * 46),
    });
  };

  const removeSwatch = (swatchId: string) => {
    pushHistory();
    updateItem(item.id, {
      swatches: item.swatches.filter((sw) => sw.id !== swatchId),
    });
  };

  // Global window pointer listeners so DOM reorders & XP-Pen stylus drags NEVER lose capture!
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const current = dragRef.current;
      if (!current) return;

      const rect = cardBodyRef.current?.getBoundingClientRect();
      let isOutside = false;
      if (rect) {
        isOutside =
          e.clientX < rect.left - POP_OUT_THRESHOLD_PX ||
          e.clientX > rect.right + POP_OUT_THRESHOLD_PX ||
          e.clientY < rect.top - POP_OUT_THRESHOLD_PX ||
          e.clientY > rect.bottom + POP_OUT_THRESHOLD_PX;
      }

      const latestPalette = useCanvasStore
        .getState()
        .items.find((it): it is PaletteItem => it.id === item.id && it.type === 'palette');
      const swatches = latestPalette?.swatches ?? item.swatches;

      if (!isOutside) {
        let targetIdx = current.index;
        for (let i = 0; i < swatches.length; i++) {
          const rowEl = rowRefs.current[i];
          if (!rowEl) continue;
          const r = rowEl.getBoundingClientRect();
          const midY = r.top + r.height / 2;
          if (e.clientY < midY) {
            targetIdx = i;
            break;
          }
          targetIdx = i;
        }

        if (targetIdx !== current.index) {
          if (!historyPushedRef.current) {
            pushHistory();
            historyPushedRef.current = true;
          }
          const reordered = [...swatches];
          const [moved] = reordered.splice(current.index, 1);
          if (moved) {
            reordered.splice(targetIdx, 0, moved);
            updateItem(item.id, { swatches: reordered });
            const nextState: SwatchDragState = {
              ...current,
              index: targetIdx,
              clientX: e.clientX,
              clientY: e.clientY,
              poppedOut: false,
            };
            dragRef.current = nextState;
            setDragUI(nextState);
            return;
          }
        }
      }

      const nextState: SwatchDragState = {
        ...current,
        clientX: e.clientX,
        clientY: e.clientY,
        poppedOut: isOutside,
      };
      dragRef.current = nextState;
      setDragUI(nextState);
    };

    const onUp = (e: PointerEvent) => {
      const current = dragRef.current;
      if (!current) return;
      dragRef.current = null;
      setDragUI(null);

      if (current.poppedOut) {
        const state = useCanvasStore.getState();
        const vp = state.viewport;
        const stageRect = document
          .querySelector('[data-sparkie-canvas="true"]')
          ?.getBoundingClientRect();
        const wx = (e.clientX - (stageRect?.left ?? 0) - vp.x) / vp.zoom - 63;
        const wy = (e.clientY - (stageRect?.top ?? 48) - vp.y) / vp.zoom - 82;

        const latestPalette = state.items.find(
          (it): it is PaletteItem => it.id === item.id && it.type === 'palette'
        );
        if (latestPalette) {
          updateItem(item.id, {
            swatches: latestPalette.swatches.filter((sw) => sw.id !== current.swatch.id),
          });
        }
        addSwatchCard(current.swatch.hex, current.swatch.label, wx, wy);
        showToast(`Popped out ${current.swatch.label || current.swatch.hex}`);
      }
    };

    window.addEventListener('pointermove', onMove, true);
    window.addEventListener('pointerup', onUp, true);
    return () => {
      window.removeEventListener('pointermove', onMove, true);
      window.removeEventListener('pointerup', onUp, true);
    };
  }, [item.id, item.swatches, pushHistory, updateItem, addSwatchCard, showToast]);

  const startSwatchDrag = (e: React.PointerEvent, swatch: ColorSwatch, index: number) => {
    e.stopPropagation();
    e.preventDefault();
    historyPushedRef.current = false;
    const initial: SwatchDragState = {
      swatch,
      index,
      clientX: e.clientX,
      clientY: e.clientY,
      poppedOut: false,
    };
    dragRef.current = initial;
    setDragUI(initial);
  };

  return (
    <>
      <CanvasCard
        item={item}
        minWidth={240}
        minHeight={185}
        style={
          isDockTarget
            ? {
                outline: '2.5px dashed var(--accent)',
                outlineOffset: '4px',
              }
            : undefined
        }
      >
        <div
          key={nudgeKey > 0 ? `pal-${nudgeKey}` : 'pal-0'}
          ref={cardBodyRef}
          className={`w-full h-full flex flex-col overflow-hidden rounded-2xl transition-all duration-200 ${
            nudgeKey > 0 ? 'sparkie-palette-nudge' : ''
          }`}
        >
          {/* Dedicated Top Drag Handle Bar */}
          <div
            className="h-6 px-3 flex items-center justify-center gap-1 border-b shrink-0 cursor-grab active:cursor-grabbing touch-none"
            style={{
              background: isDockTarget ? 'var(--accent)' : 'var(--accent-soft)',
              borderColor: 'var(--border-subtle)',
              color: isDockTarget ? '#FFFFFF' : 'var(--accent)',
            }}
            title="Drag here to move palette"
          >
            {isDockTarget ? (
              <span className="text-[10px] font-bold tracking-wide">Drop swatch to dock ✦</span>
            ) : (
              <GripHorizontal size={14} />
            )}
          </div>

          <div className="flex-1 p-3 flex flex-col gap-2 overflow-hidden">
            <div className="flex items-center justify-between gap-2">
              <input
                type="text"
                value={item.title}
                onChange={(e) => updateItem(item.id, { title: e.target.value })}
                className="w-full bg-transparent text-xs font-bold outline-none"
                style={{ color: 'var(--text-main)' }}
              />
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => startEyedropper({ type: 'palette', itemId: item.id })}
                  className="p-1 rounded-lg hover:opacity-80"
                  style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                  title="Screen Eyedropper"
                >
                  <Pipette size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => addSwatch()}
                  className="p-1 rounded-lg hover:opacity-80"
                  style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                  title="Add swatch"
                >
                  <Plus size={13} />
                </button>
              </div>
            </div>

            <div className="flex-1 flex flex-col gap-1.5 overflow-y-auto pr-0.5">
              {item.swatches.length === 0 ? (
                <div
                  className="flex-1 rounded-xl border border-dashed flex items-center justify-center text-[11px] text-center px-3"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                >
                  Drag a Pantone swatch here or click +
                </div>
              ) : (
                item.swatches.map((sw, idx) => {
                  const isDraggingThis = dragUI?.swatch.id === sw.id;
                  const isJustDocked = isFreshItem(sw.id);
                  const showDropBefore = isDockTarget && dockInsertIndex === idx;
                  const showDropAfterLast =
                    isDockTarget &&
                    idx === item.swatches.length - 1 &&
                    (dockInsertIndex === null || dockInsertIndex >= item.swatches.length);
                  return (
                    <React.Fragment key={sw.id}>
                      {showDropBefore && (
                        <div className="flex items-center gap-1 py-0.5 px-1 animate-pulse">
                          <span className="w-2 h-2 rounded-full shrink-0" style={{ background: dockPullState?.swatchHex || 'var(--accent)' }} />
                          <div className="h-1 flex-1 rounded-full" style={{ background: 'var(--accent)' }} />
                          <span className="w-2 h-2 rounded-full shrink-0" style={{ background: dockPullState?.swatchHex || 'var(--accent)' }} />
                        </div>
                      )}
                      <div
                        ref={(el) => {
                          rowRefs.current[idx] = el;
                        }}
                        data-no-drag="true"
                        onPointerDown={(e) => {
                          const t = e.target as HTMLElement;
                          if (t.closest('button, input, label')) return;
                          startSwatchDrag(e, sw, idx);
                        }}
                        className={`group flex items-center justify-between gap-1.5 p-1.5 rounded-xl border transition-all touch-none cursor-grab active:cursor-grabbing ${
                          isJustDocked
                            ? 'sparkie-swatch-dock'
                            : isFreshPaletteRef.current
                              ? 'sparkie-swatch-cascade'
                              : ''
                        }`}
                        style={{
                          borderColor: isDraggingThis ? 'var(--accent)' : 'var(--border-subtle)',
                          background: isDraggingThis ? 'var(--accent-soft)' : 'transparent',
                          opacity: isDraggingThis && dragUI?.poppedOut ? 0.35 : 1,
                          animationDelay:
                            !isJustDocked && isFreshPaletteRef.current ? `${idx * 50}ms` : undefined,
                        }}
                      >
                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        {/* Reorder / Pop-Out Grip */}
                        <div
                          data-no-drag="true"
                          onPointerDown={(e) => startSwatchDrag(e, sw, idx)}
                          className="px-1 py-1 rounded cursor-grab active:cursor-grabbing touch-none opacity-55 group-hover:opacity-100 transition-opacity shrink-0"
                          style={{ color: 'var(--text-muted)' }}
                          title="Drag up/down to reorder • Drag outside to pop out Pantone card"
                        >
                          <GripVertical size={14} />
                        </div>

                        <label className="relative w-6 h-6 rounded-lg overflow-hidden shrink-0 cursor-pointer border border-black/10 art-visual">
                          <input
                            type="color"
                            value={sw.hex}
                            onChange={(e) => {
                              const nextHex = e.target.value.toUpperCase();
                              updateSwatch(sw.id, { hex: nextHex, label: getColorName(nextHex) });
                            }}
                            className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                          />
                          <span className="block w-full h-full" style={{ background: sw.hex }} />
                        </label>

                        {/* Swatch Name + Hex */}
                        <div className="flex flex-col min-w-0 flex-1 leading-tight">
                          <input
                            type="text"
                            value={sw.label}
                            onChange={(e) => updateSwatch(sw.id, { label: e.target.value })}
                            placeholder="Color name"
                            className="w-full bg-transparent text-[11px] font-semibold outline-none truncate"
                            style={{ color: 'var(--text-main)' }}
                          />
                          <button
                            type="button"
                            onClick={() => copyHex(sw.hex)}
                            className="font-mono text-[10px] flex items-center gap-1 hover:underline text-left w-fit"
                            style={{ color: 'var(--text-muted)' }}
                            title="Click to copy hex"
                          >
                            <span>{sw.hex}</span>
                            <Copy size={9} className="opacity-0 group-hover:opacity-65 transition-opacity" />
                          </button>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => removeSwatch(sw.id)}
                        className="opacity-0 group-hover:opacity-60 hover:!opacity-100 p-0.5 shrink-0"
                        style={{ color: 'var(--text-muted)' }}
                        title="Remove color"
                      >
                        <X size={12} />
                      </button>
                    </div>
                    {showDropAfterLast && (
                      <div className="flex items-center gap-1 py-0.5 px-1 animate-pulse">
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ background: dockPullState?.swatchHex || 'var(--accent)' }} />
                        <div className="h-1 flex-1 rounded-full" style={{ background: 'var(--accent)' }} />
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ background: dockPullState?.swatchHex || 'var(--accent)' }} />
                      </div>
                    )}
                    </React.Fragment>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </CanvasCard>

      {/* Cute Gooey Blob Pull-In Bridge when dragging an external SwatchCard into this Palette */}
      {isDockTarget && dockPullState && dockPullState.paletteId === item.id && (() => {
        const localX = dockPullState.worldX - item.x;
        const localY = dockPullState.worldY - item.y;
        const edgeX = Math.max(0, Math.min(item.width, localX));
        // Anchor on the exact target insertion slot Y, gliding softly toward the swatch's Y for organic flex!
        const slotIdx = dockInsertIndex ?? item.swatches.length;
        const slotY = Math.max(32, Math.min(item.height - 20, 66 + slotIdx * 44));
        const edgeY = slotY * 0.65 + Math.max(16, Math.min(item.height - 16, localY)) * 0.35;
        const d = buildGooeyBridgePath(edgeX, edgeY, localX, localY, 175);
        if (!d) return null;
        return (
          <svg className="absolute inset-0 w-full h-full pointer-events-none overflow-visible z-40">
            <path d={d} fill={dockPullState.swatchHex} fillOpacity={0.85} stroke="#FFFFFF" strokeWidth={1.5} />
          </svg>
        );
      })()}

      {/* Cute Gooey Blob Pull-Out Bridge + Floating Pantone Ghost when pulling swatch out */}
      {dragUI?.poppedOut &&
        createPortal(
          <>
            {(() => {
              const rect = cardBodyRef.current?.getBoundingClientRect();
              if (!rect) return null;
              const rowRect = rowRefs.current[dragUI.index]?.getBoundingClientRect();
              const rowCenterY = rowRect ? rowRect.top + rowRect.height / 2 : rect.top + rect.height / 2;
              const edgeX = Math.max(rect.left, Math.min(rect.right, dragUI.clientX));
              // Blend row origin Y with cursor Y so moving up/down bends & swings the blob fluidly!
              const clampedCursorY = Math.max(rect.top + 16, Math.min(rect.bottom - 16, dragUI.clientY));
              const edgeY = rowCenterY * 0.62 + clampedCursorY * 0.38;
              const d = buildGooeyBridgePath(edgeX, edgeY, dragUI.clientX, dragUI.clientY, 185);
              if (!d) return null;
              return (
                <svg className="fixed inset-0 w-screen h-screen pointer-events-none z-40">
                  <path d={d} fill={dragUI.swatch.hex} fillOpacity={0.9} stroke="#FFFFFF" strokeWidth={1.5} />
                </svg>
              );
            })()}
            <div
              className="fixed z-50 pointer-events-none w-24 h-32 rounded-2xl overflow-hidden shadow-2xl border flex flex-col transition-transform duration-75"
              style={{
                left: dragUI.clientX - 48,
                top: dragUI.clientY - 64,
                transform: (() => {
                  const rowRect = rowRefs.current[dragUI.index]?.getBoundingClientRect();
                  const originY = rowRect ? rowRect.top + rowRect.height / 2 : dragUI.clientY;
                  const tilt = Math.max(-10, Math.min(10, (dragUI.clientY - originY) * 0.08));
                  return `rotate(${tilt.toFixed(1)}deg)`;
                })(),
                background: 'var(--bg-surface)',
                borderColor: 'var(--accent)',
              }}
            >
              <div className="flex-1 w-full" style={{ background: dragUI.swatch.hex }} />
              <div className="px-2 py-1.5 leading-tight">
                <div className="text-[10px] font-mono font-bold" style={{ color: 'var(--text-main)' }}>
                  {dragUI.swatch.hex}
                </div>
                <div className="text-[9px] truncate" style={{ color: 'var(--text-muted)' }}>
                  {dragUI.swatch.label}
                </div>
              </div>
            </div>
          </>,
          document.body
        )}
    </>
  );
};
