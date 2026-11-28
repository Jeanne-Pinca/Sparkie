import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { RotateCcw, Scissors, Sparkles, X } from 'lucide-react';
import { cutoutImagePolygon } from '../utils/imageTools';
import { useCanvasStore } from '../store/useCanvasStore';
import type { ImageItem } from '../types/canvas';

interface ImageCutoutModalProps {
  open: boolean;
  item: ImageItem;
  onClose: () => void;
}

export const ImageCutoutModal: React.FC<ImageCutoutModalProps> = ({ open, item, onClose }) => {
  const addImage = useCanvasStore((s) => s.addImage);
  const updateItem = useCanvasStore((s) => s.updateItem);
  const showToast = useCanvasStore((s) => s.showToast);

  const stageRef = useRef<HTMLDivElement>(null);
  const [points, setPoints] = useState<[number, number][]>([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [replaceOriginal, setReplaceOriginal] = useState(false);
  const [busy, setBusy] = useState(false);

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
    const p = toNorm(e.clientX, e.clientY);
    if (!p) return;
    setPoints([p]);
    setIsDrawing(true);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDrawing) return;
    const p = toNorm(e.clientX, e.clientY);
    if (!p) return;
    setPoints((prev) => {
      const last = prev[prev.length - 1];
      if (last && Math.hypot(p[0] - last[0], p[1] - last[1]) < 0.006) return prev;
      return [...prev, p];
    });
  };

  const handlePointerUp = () => {
    setIsDrawing(false);
  };

  const handleExtract = async () => {
    if (points.length < 3 || busy) return;
    setBusy(true);
    try {
      const result = await cutoutImagePolygon(item.src, points, Boolean(item.flippedX));
      if (!result) {
        showToast('Could not extract cutout');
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
      setPoints([]);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const svgPoints = points.map(([nx, ny]) => `${nx * 100},${ny * 100}`).join(' ');

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4 select-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-3xl border shadow-2xl flex flex-col overflow-hidden"
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        {/* Header */}
        <div
          className="px-5 py-3.5 border-b flex items-center justify-between gap-2"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2">
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center"
              style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <Scissors size={15} />
            </div>
            <div>
              <h2 className="text-xs font-bold" style={{ color: 'var(--text-main)' }}>
                Scrapbook Lasso Cutter
              </h2>
              <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                Trace around any subject with your pen or mouse to cut out a transparent sticker
              </p>
            </div>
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

        {/* Interactive Image Tracing Stage */}
        <div
          className="p-5 flex items-center justify-center min-h-[340px] max-h-[62vh] overflow-hidden"
          style={{ background: 'var(--bg-canvas)' }}
        >
          <div
            ref={stageRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="relative inline-block max-w-full max-h-[54vh] rounded-2xl overflow-hidden shadow-lg cursor-crosshair touch-none"
            style={{
              backgroundImage:
                'linear-gradient(45deg, rgba(0,0,0,0.05) 25%, transparent 25%), linear-gradient(-45deg, rgba(0,0,0,0.05) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(0,0,0,0.05) 75%), linear-gradient(-45deg, transparent 75%, rgba(0,0,0,0.05) 75%)',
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

            {/* Live Freehand Lasso Cutout Overlay */}
            {points.length > 1 && (
              <svg
                className="absolute inset-0 w-full h-full pointer-events-none"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
              >
                {!isDrawing && points.length >= 3 && (
                  <defs>
                    <mask id="sparkie-cutout-dim">
                      <rect x="0" y="0" width="100" height="100" fill="white" />
                      <polygon points={svgPoints} fill="black" />
                    </mask>
                  </defs>
                )}
                {!isDrawing && points.length >= 3 && (
                  <rect
                    x="0"
                    y="0"
                    width="100"
                    height="100"
                    fill="rgba(25, 16, 22, 0.52)"
                    mask="url(#sparkie-cutout-dim)"
                  />
                )}
                <polygon
                  points={svgPoints}
                  fill="rgba(229, 115, 153, 0.14)"
                  stroke="#FFFFFF"
                  strokeWidth="0.9"
                  vectorEffect="non-scaling-stroke"
                />
                <polygon
                  points={svgPoints}
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth="0.65"
                  strokeDasharray="2 1.2"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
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
              onClick={() => setPoints([])}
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
