import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { PenTool, RotateCcw, Scissors, Sparkles, Spline, X } from 'lucide-react';
import { cutoutImagePolygon } from '../utils/imageTools';
import { hideInAppBrowser } from '../utils/desktop';
import { useCanvasStore } from '../store/useCanvasStore';
import type { ImageItem } from '../types/canvas';

interface ImageCutoutModalProps {
  open: boolean;
  item: ImageItem;
  onClose: () => void;
}

type CutMode = 'freehand' | 'polygon';

export const ImageCutoutModal: React.FC<ImageCutoutModalProps> = ({ open, item, onClose }) => {
  const addImage = useCanvasStore((s) => s.addImage);
  const updateItem = useCanvasStore((s) => s.updateItem);
  const showToast = useCanvasStore((s) => s.showToast);
  const setLoadingMessage = useCanvasStore((s) => s.setLoadingMessage);

  const stageRef = useRef<HTMLDivElement>(null);
  const isDrawingRef = useRef(false);

  const [mode, setMode] = useState<CutMode>('freehand');
  const [points, setPoints] = useState<[number, number][]>([]);
  const [closed, setClosed] = useState(false);
  const [hoverPt, setHoverPt] = useState<[number, number] | null>(null);
  const [replaceOriginal, setReplaceOriginal] = useState(false);
  const [busy, setBusy] = useState(false);

  // Temporarily hide the native split-screen Reference Browser WebView2 while the modal is open
  // so it NEVER covers the modal or its buttons, and restore it cleanly on close!
  useEffect(() => {
    if (!open) return;
    void hideInAppBrowser();
    return () => {
      window.dispatchEvent(new Event('resize'));
    };
  }, [open]);

  // Global pointerup failsafe so freehand tracing ALWAYS ends cleanly even if released outside the image
  useEffect(() => {
    if (!open) return;
    const onWinUp = () => {
      if (!isDrawingRef.current) return;
      isDrawingRef.current = false;
      setPoints((prev) => {
        if (prev.length >= 3) {
          setClosed(true);
          return prev;
        }
        setClosed(false);
        return [];
      });
    };
    window.addEventListener('pointerup', onWinUp);
    window.addEventListener('pointercancel', onWinUp);
    return () => {
      window.removeEventListener('pointerup', onWinUp);
      window.removeEventListener('pointercancel', onWinUp);
    };
  }, [open]);

  if (!open) return null;

  const toNorm = (clientX: number, clientY: number): [number, number] | null => {
    const el = stageRef.current;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return null;
    return [
      Math.max(0, Math.min(1, (clientX - r.left) / r.width)),
      Math.max(0, Math.min(1, (clientY - r.top) / r.height)),
    ];
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const p = toNorm(e.clientX, e.clientY);
    if (!p) return;

    if (mode === 'freehand') {
      isDrawingRef.current = true;
      setClosed(false);
      setPoints([p]);
      return;
    }

    // Polygon (click-to-click) mode:
    if (closed) {
      // Starting a brand-new polygon
      setClosed(false);
      setPoints([p]);
      return;
    }

    // Clicking near the first vertex closes the polygon!
    if (points.length >= 3) {
      const first = points[0];
      const dist = Math.hypot(p[0] - first[0], p[1] - first[1]);
      if (dist < 0.045) {
        setClosed(true);
        setHoverPt(null);
        return;
      }
    }
    setPoints((prev) => [...prev, p]);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const p = toNorm(e.clientX, e.clientY);
    if (!p) return;

    if (mode === 'polygon') {
      if (!closed && points.length > 0) setHoverPt(p);
      return;
    }

    if (!isDrawingRef.current) return;
    setPoints((prev) => {
      const last = prev[prev.length - 1];
      if (last && Math.hypot(p[0] - last[0], p[1] - last[1]) < 0.008) return prev;
      return [...prev, p];
    });
  };

  const handleDoubleClick = (e: React.MouseEvent) => {
    if (mode !== 'polygon' || closed) return;
    e.preventDefault();
    e.stopPropagation();
    if (points.length >= 3) {
      setClosed(true);
      setHoverPt(null);
    }
  };

  const handleReset = () => {
    isDrawingRef.current = false;
    setPoints([]);
    setClosed(false);
    setHoverPt(null);
  };

  const handleExtract = async () => {
    if (points.length < 3 || busy) return;
    setBusy(true);
    setLoadingMessage('Extracting scrapbook sticker...');
    try {
      const result = await cutoutImagePolygon(item.src, points, {
        flippedX: Boolean(item.flippedX),
      });
      if (!result) {
        showToast('Could not extract cutout from this image');
        return;
      }
      const scale = Math.min(1, 320 / Math.max(result.width, result.height));
      const w = Math.max(70, Math.round(result.width * scale));
      const h = Math.max(70, Math.round(result.height * scale));
      if (replaceOriginal) {
        updateItem(item.id, { src: result.dataUrl, width: w, height: h, flippedX: false });
        showToast('Replaced image with cutout ✦');
      } else {
        const cleanName = item.name.replace(/\.[^.]+$/, '');
        addImage(result.dataUrl, `${cleanName} Cutout`, item.x + item.width + 24, item.y, w, h);
        showToast('Extracted scrapbook cutout onto board ✦');
      }
      handleReset();
      onClose();
    } catch {
      showToast('Could not export cutout (remote image blocked)');
    } finally {
      setBusy(false);
      setLoadingMessage(null);
    }
  };

  const svgPoints = points.map(([nx, ny]) => `${nx * 100},${ny * 100}`).join(' ');
  const previewPolyline =
    !closed && mode === 'polygon' && hoverPt && points.length > 0
      ? [...points, hoverPt].map(([nx, ny]) => `${nx * 100},${ny * 100}`).join(' ')
      : svgPoints;
  const maskId = `sparkie-cutout-mask-${item.id}`;

  return createPortal(
    <div
      onPointerDown={(e) => e.stopPropagation()}
      onPointerMove={(e) => e.stopPropagation()}
      onPointerUp={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      onClick={onClose}
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4 select-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-3xl border shadow-2xl flex flex-col overflow-hidden"
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        {/* Header */}
        <div
          className="px-5 py-3.5 border-b flex items-center justify-between gap-2 flex-wrap"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2">
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
              style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <Scissors size={15} />
            </div>
            <div>
              <h2 className="text-xs font-bold" style={{ color: 'var(--text-main)' }}>
                Scrapbook Lasso Cutter
              </h2>
              <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                {mode === 'freehand'
                  ? 'Press & drag around your subject — release to finish the cutout'
                  : 'Click corner by corner — click the glowing start dot (or double-click) to close'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Mode Switcher: Freehand Drag vs Polygon Click-to-Click */}
            <div
              className="flex items-center gap-0.5 p-0.5 rounded-xl border"
              style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
            >
              <button
                type="button"
                onClick={() => {
                  setMode('freehand');
                  handleReset();
                }}
                className="px-2 py-1 rounded-lg text-[10px] font-semibold flex items-center gap-1 transition-all"
                style={{
                  background: mode === 'freehand' ? 'var(--accent)' : 'transparent',
                  color: mode === 'freehand' ? '#FFFFFF' : 'var(--text-muted)',
                }}
              >
                <PenTool size={11} />
                <span>Freehand</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('polygon');
                  handleReset();
                }}
                className="px-2 py-1 rounded-lg text-[10px] font-semibold flex items-center gap-1 transition-all"
                style={{
                  background: mode === 'polygon' ? 'var(--accent)' : 'transparent',
                  color: mode === 'polygon' ? '#FFFFFF' : 'var(--text-muted)',
                }}
              >
                <Spline size={11} />
                <span>Polygon</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 rounded-full border flex items-center justify-center hover:opacity-75"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
            >
              <X size={13} />
            </button>
          </div>
        </div>

        {/* Interactive Image Tracing Stage */}
        <div
          className="p-5 flex items-center justify-center min-h-[340px] max-h-[62vh] overflow-hidden"
          style={{ background: 'var(--bg-canvas)' }}
        >
          <div
            ref={stageRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onDoubleClick={handleDoubleClick}
            className="relative inline-block max-w-full max-h-[54vh] rounded-2xl overflow-hidden shadow-lg cursor-crosshair touch-none"
            style={{
              backgroundImage:
                'linear-gradient(45deg, rgba(0,0,0,0.06) 25%, transparent 25%), linear-gradient(-45deg, rgba(0,0,0,0.06) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(0,0,0,0.06) 75%), linear-gradient(-45deg, transparent 75%, rgba(0,0,0,0.06) 75%)',
              backgroundSize: '16px 16px',
              backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
            }}
          >
            <img
              src={item.src}
              alt={item.name}
              draggable={false}
              className="block max-w-full max-h-[54vh] object-contain pointer-events-none select-none"
              style={{ transform: item.flippedX ? 'scaleX(-1)' : undefined }}
            />

            {/* High-Contrast Cutout Path Overlay */}
            {points.length > 0 && (
              <svg
                className="absolute inset-0 w-full h-full pointer-events-none"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
              >
                {closed && points.length >= 3 && (
                  <>
                    <defs>
                      <mask id={maskId}>
                        <rect x="0" y="0" width="100" height="100" fill="white" />
                        <polygon points={svgPoints} fill="black" />
                      </mask>
                    </defs>
                    <rect
                      x="0"
                      y="0"
                      width="100"
                      height="100"
                      fill="rgba(18, 12, 16, 0.58)"
                      mask={`url(#${maskId})`}
                    />
                  </>
                )}

                {closed ? (
                  <>
                    <polygon
                      points={svgPoints}
                      fill="rgba(229, 115, 153, 0.14)"
                      stroke="#FFFFFF"
                      strokeWidth="3"
                      vectorEffect="non-scaling-stroke"
                    />
                    <polygon
                      points={svgPoints}
                      fill="none"
                      stroke="#FF5C93"
                      strokeWidth="2"
                      strokeDasharray="6 4"
                      vectorEffect="non-scaling-stroke"
                    />
                  </>
                ) : (
                  <>
                    <polyline
                      points={previewPolyline}
                      fill="none"
                      stroke="#FFFFFF"
                      strokeWidth="3"
                      vectorEffect="non-scaling-stroke"
                    />
                    <polyline
                      points={previewPolyline}
                      fill="none"
                      stroke="#FF5C93"
                      strokeWidth="2"
                      strokeDasharray="5 3"
                      vectorEffect="non-scaling-stroke"
                    />
                  </>
                )}
              </svg>
            )}

            {/* Glowing Start Vertex Dot in Polygon mode so closing the shape is effortless */}
            {mode === 'polygon' && !closed && points.length > 0 && (
              <div
                className="absolute w-3.5 h-3.5 rounded-full border-2 border-white shadow-md pointer-events-none"
                style={{
                  left: `${points[0][0] * 100}%`,
                  top: `${points[0][1] * 100}%`,
                  transform: 'translate(-50%, -50%)',
                  background: points.length >= 3 ? '#2ECC71' : '#FF5C93',
                }}
              />
            )}
          </div>
        </div>

        {/* Footer Controls */}
        <div
          className="px-5 py-3 border-t flex items-center justify-between gap-2 flex-wrap"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <label className="flex items-center gap-1.5 text-[11px] cursor-pointer" style={{ color: 'var(--text-muted)' }}>
            <input
              type="checkbox"
              checked={replaceOriginal}
              onChange={(e) => setReplaceOriginal(e.target.checked)}
              className="w-3.5 h-3.5 accent-[var(--accent)]"
            />
            <span>Replace original image</span>
          </label>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleReset}
              disabled={points.length === 0}
              className="px-3 py-1.5 rounded-xl border text-[11px] font-semibold flex items-center gap-1 disabled:opacity-40 hover:opacity-80"
              style={{
                background: 'var(--bg-canvas)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-main)',
              }}
            >
              <RotateCcw size={12} />
              <span>Redraw</span>
            </button>
            <button
              type="button"
              onClick={() => void handleExtract()}
              disabled={points.length < 3 || busy}
              className="px-3.5 py-1.5 rounded-xl text-[11px] font-bold text-white flex items-center gap-1.5 disabled:opacity-40 hover:opacity-90"
              style={{ background: 'var(--accent)' }}
            >
              <Sparkles size={12} />
              <span>{busy ? 'Cutting...' : replaceOriginal ? 'Apply Cutout' : 'Extract Sticker'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
