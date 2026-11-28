import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  GripHorizontal,
  Layers as LayersIcon,
  Palette,
  Sliders,
  Wrench,
  X,
} from 'lucide-react';
import {
  useWorkspaceStore,
  type PanelConfig,
  type PanelId,
} from '../store/useWorkspaceStore';
import { ToolboxPanel } from './panels/ToolboxPanel';
import { ToolPropertyPanel } from './panels/ToolPropertyPanel';
import { ColorStudioPanel } from './panels/ColorStudioPanel';
import { LayersPanel } from './LayersPanel';

function renderPanelIcon(id: PanelId): React.ReactNode {
  switch (id) {
    case 'toolbox':
      return <Wrench size={11} style={{ color: 'var(--accent)' }} />;
    case 'toolProperty':
      return <Sliders size={11} style={{ color: 'var(--accent)' }} />;
    case 'colorStudio':
      return <Palette size={11} style={{ color: 'var(--accent)' }} />;
    case 'layers':
      return <LayersIcon size={11} style={{ color: 'var(--accent)' }} />;
  }
}

function renderPanelBody(id: PanelId): React.ReactNode {
  switch (id) {
    case 'toolbox':
      return <ToolboxPanel />;
    case 'toolProperty':
      return <ToolPropertyPanel />;
    case 'colorStudio':
      return <ColorStudioPanel />;
    case 'layers':
      return <LayersPanel />;
  }
}

interface PanelChromeProps {
  panel: PanelConfig;
  containerRef: React.RefObject<HTMLDivElement | null>;
}

const PanelChrome: React.FC<PanelChromeProps> = ({ panel, containerRef }) => {
  const togglePanelCollapsed = useWorkspaceStore((s) => s.togglePanelCollapsed);
  const setPanelVisible = useWorkspaceStore((s) => s.setPanelVisible);
  const movePanelFloating = useWorkspaceStore((s) => s.movePanelFloating);
  const dockPanel = useWorkspaceStore((s) => s.dockPanel);
  const setDraggingPanel = useWorkspaceStore((s) => s.setDraggingPanel);

  const dragRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    started: boolean;
  } | null>(null);

  const handleHeaderPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button')) return;
    e.stopPropagation();

    const cardRect = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect();
    const rootRect = containerRef.current?.getBoundingClientRect();
    const relX = rootRect ? cardRect.left - rootRect.left : panel.x;
    const relY = rootRect ? cardRect.top - rootRect.top : panel.y;

    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: relX,
      origY: relY,
      started: false,
    };

    const onMove = (ev: PointerEvent) => {
      const st = dragRef.current;
      if (!st) return;
      const dx = ev.clientX - st.startX;
      const dy = ev.clientY - st.startY;
      if (!st.started && Math.hypot(dx, dy) < 6) return;
      st.started = true;

      const rr = containerRef.current?.getBoundingClientRect();
      const relCursorX = rr ? ev.clientX - rr.left : ev.clientX;
      const totalW = rr ? rr.width : window.innerWidth;

      let dropSide: 'left' | 'right' | null = null;
      if (relCursorX < 120) dropSide = 'left';
      else if (relCursorX > totalW - 120) dropSide = 'right';

      setDraggingPanel(panel.id, dropSide);
      movePanelFloating(panel.id, st.origX + dx, st.origY + dy);
    };

    const onUp = (ev: PointerEvent) => {
      const st = dragRef.current;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      dragRef.current = null;
      setDraggingPanel(null, null);

      if (!st?.started) return;
      const rr = containerRef.current?.getBoundingClientRect();
      const relCursorX = rr ? ev.clientX - rr.left : ev.clientX;
      const totalW = rr ? rr.width : window.innerWidth;

      if (relCursorX < 120) {
        dockPanel(panel.id, 'left');
      } else if (relCursorX > totalW - 120) {
        dockPanel(panel.id, 'right');
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const isFloating = panel.dock === 'floating';
  const isLayers = panel.id === 'layers';
  // Clamp floating panels safely inside the visible workspace so no panel can EVER get lost off-screen!
  const maxFloatX =
    typeof window !== 'undefined' ? Math.max(8, window.innerWidth - Math.min(panel.width, 280) - 12) : 900;
  const maxFloatY = typeof window !== 'undefined' ? Math.max(12, window.innerHeight - 120) : 600;
  const clampedX = Math.max(8, Math.min(maxFloatX, panel.x));
  const clampedY = Math.max(12, Math.min(maxFloatY, panel.y));

  return (
    <section
      onPointerDown={(e) => e.stopPropagation()}
      className={`flex flex-col border overflow-hidden ${
        isFloating
          ? 'absolute z-40 glass-panel rounded-2xl shadow-2xl pointer-events-auto'
          : `rounded-2xl shadow-sm ${isLayers && !panel.collapsed ? 'flex-1 min-h-[210px]' : 'shrink-0'}`
      }`}
      style={{
        background: 'var(--bg-surface)',
        borderColor: 'var(--border-subtle)',
        ...(isFloating
          ? {
              left: clampedX,
              top: clampedY,
              width: panel.width,
              maxHeight: isLayers ? '68vh' : '80vh',
            }
          : {}),
      }}
    >
      {/* Draggable Panel Header Bar */}
      <div
        onPointerDown={handleHeaderPointerDown}
        className="h-7 px-2.5 flex items-center justify-between gap-1.5 border-b cursor-grab active:cursor-grabbing select-none touch-none shrink-0"
        style={{
          background: 'var(--bg-sidebar)',
          borderColor: panel.collapsed ? 'transparent' : 'var(--border-subtle)',
        }}
        title="Drag to float or snap to Left / Right dock"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <GripHorizontal size={11} style={{ color: 'var(--text-muted)' }} />
          {renderPanelIcon(panel.id)}
          <span className="text-[11px] font-bold truncate" style={{ color: 'var(--text-main)' }}>
            {panel.title}
          </span>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => togglePanelCollapsed(panel.id)}
            className="p-0.5 rounded hover:opacity-75"
            style={{ color: 'var(--text-muted)' }}
            title={panel.collapsed ? 'Expand panel' : 'Collapse panel'}
          >
            {panel.collapsed ? <ChevronDown size={12} /> : <ChevronUp size={12} />}
          </button>
          <button
            type="button"
            onClick={() => setPanelVisible(panel.id, false)}
            className="p-0.5 rounded hover:opacity-75"
            style={{ color: 'var(--text-muted)' }}
            title="Hide panel"
          >
            <X size={12} />
          </button>
        </div>
      </div>

      {/* Panel Body */}
      {!panel.collapsed && (
        <div
          className={`p-2.5 ${
            isLayers ? 'flex-1 min-h-0 flex flex-col overflow-hidden' : 'overflow-y-auto'
          }`}
        >
          {renderPanelBody(panel.id)}
        </div>
      )}
    </section>
  );
};

interface WorkspaceShellProps {
  children: React.ReactNode;
}

export const WorkspaceShell: React.FC<WorkspaceShellProps> = ({ children }) => {
  const containerRef = useRef<HTMLDivElement>(null);

  const panels = useWorkspaceStore((s) => s.panels);
  const leftDockWidth = useWorkspaceStore((s) => s.leftDockWidth);
  const rightDockWidth = useWorkspaceStore((s) => s.rightDockWidth);
  const leftDockCollapsed = useWorkspaceStore((s) => s.leftDockCollapsed);
  const rightDockCollapsed = useWorkspaceStore((s) => s.rightDockCollapsed);
  const zenMode = useWorkspaceStore((s) => s.zenMode);
  const dropHighlightSide = useWorkspaceStore((s) => s.dropHighlightSide);

  const toggleZenMode = useWorkspaceStore((s) => s.toggleZenMode);
  const setLeftDockWidth = useWorkspaceStore((s) => s.setLeftDockWidth);
  const setRightDockWidth = useWorkspaceStore((s) => s.setRightDockWidth);
  const toggleLeftDockCollapsed = useWorkspaceStore((s) => s.toggleLeftDockCollapsed);
  const toggleRightDockCollapsed = useWorkspaceStore((s) => s.toggleRightDockCollapsed);

  // Auto-hide the Focus Mode indicator pill after 2.8 seconds so it never clutters the canvas
  const [showZenPill, setShowZenPill] = useState(false);
  useEffect(() => {
    if (!zenMode) {
      setShowZenPill(false);
      return;
    }
    setShowZenPill(true);
    const timer = setTimeout(() => {
      setShowZenPill(false);
    }, 2800);
    return () => clearTimeout(timer);
  }, [zenMode]);

  // Global Tab shortcut: CSP / Photoshop instant hide/show all workspace panels!
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;
      if (e.key === 'Tab' && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault();
        toggleZenMode();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggleZenMode]);

  const leftPanels = Object.values(panels)
    .filter((p) => p.visible && p.dock === 'left')
    .sort((a, b) => a.order - b.order);

  const rightPanels = Object.values(panels)
    .filter((p) => p.visible && p.dock === 'right')
    .sort((a, b) => a.order - b.order);

  const floatingPanels = Object.values(panels).filter((p) => p.visible && p.dock === 'floating');

  const startDockResize = (side: 'left' | 'right', e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const origW = side === 'left' ? leftDockWidth : rightDockWidth;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      if (side === 'left') setLeftDockWidth(origW + dx);
      else setRightDockWidth(origW - dx);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  return (
    <div ref={containerRef} className="flex-1 flex relative overflow-hidden min-h-0">
      {/* LEFT DOCK (Smooth animated slide & fade on Tab Focus Mode) */}
      {leftPanels.length > 0 && (
        <aside
          className={`relative flex flex-col shrink-0 z-30 overflow-hidden transition-all duration-300 ease-out ${
            zenMode ? 'border-r-0 opacity-0 -translate-x-4 pointer-events-none' : 'border-r opacity-100 translate-x-0'
          }`}
          style={{
            width: zenMode ? 0 : leftDockCollapsed ? 28 : leftDockWidth,
            background: 'var(--bg-sidebar)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          {leftDockCollapsed ? (
            <button
              type="button"
              onClick={toggleLeftDockCollapsed}
              className="flex-1 flex flex-col items-center justify-center gap-2 hover:opacity-80"
              style={{ color: 'var(--accent)' }}
              title="Expand Left Dock"
            >
              <ChevronRight size={14} />
            </button>
          ) : (
            <>
              {/* Put Left Dock scrollbar on the OUTER left edge (opposite the right resize handle!) */}
              <div
                className="flex-1 min-h-0 overflow-y-auto"
                style={{ direction: 'rtl' }}
              >
                <div className="p-2 flex flex-col gap-2" style={{ direction: 'ltr' }}>
                  {leftPanels.map((p) => (
                    <PanelChrome key={p.id} panel={p} containerRef={containerRef} />
                  ))}
                </div>
              </div>
              {/* Slim Collapse Button */}
              <button
                type="button"
                onClick={toggleLeftDockCollapsed}
                className="h-6 border-t flex items-center justify-center gap-1 text-[10px] font-medium hover:opacity-80 shrink-0"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                title="Collapse Left Dock"
              >
                <ChevronLeft size={12} />
                <span>Hide</span>
              </button>
              {/* Width Resize Handle */}
              <div
                onPointerDown={(e) => startDockResize('left', e)}
                className="absolute top-0 bottom-0 -right-1 w-2 cursor-ew-resize z-40 touch-none hover:bg-[var(--accent)]/30 transition-colors"
              />
            </>
          )}
        </aside>
      )}

      {/* CENTER INFINITE CANVAS */}
      <div className="flex-1 flex relative overflow-hidden min-w-0">{children}</div>

      {/* RIGHT DOCK (Smooth animated slide & fade on Tab Focus Mode) */}
      {rightPanels.length > 0 && (
        <aside
          className={`relative flex flex-col shrink-0 z-30 overflow-hidden transition-all duration-300 ease-out ${
            zenMode ? 'border-l-0 opacity-0 translate-x-4 pointer-events-none' : 'border-l opacity-100 translate-x-0'
          }`}
          style={{
            width: zenMode ? 0 : rightDockCollapsed ? 28 : rightDockWidth,
            background: 'var(--bg-sidebar)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          {rightDockCollapsed ? (
            <button
              type="button"
              onClick={toggleRightDockCollapsed}
              className="flex-1 flex flex-col items-center justify-center gap-2 hover:opacity-80"
              style={{ color: 'var(--accent)' }}
              title="Expand Right Dock"
            >
              <ChevronLeft size={14} />
            </button>
          ) : (
            <>
              <div className="flex-1 min-h-0 p-2 flex flex-col gap-2 overflow-y-auto">
                {rightPanels.map((p) => (
                  <PanelChrome key={p.id} panel={p} containerRef={containerRef} />
                ))}
              </div>
              <button
                type="button"
                onClick={toggleRightDockCollapsed}
                className="h-6 border-t flex items-center justify-center gap-1 text-[10px] font-medium hover:opacity-80 shrink-0"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                title="Collapse Right Dock"
              >
                <span>Hide</span>
                <ChevronRight size={12} />
              </button>
              <div
                onPointerDown={(e) => startDockResize('right', e)}
                className="absolute top-0 bottom-0 -left-1 w-2 cursor-ew-resize z-40 touch-none hover:bg-[var(--accent)]/30 transition-colors"
              />
            </>
          )}
        </aside>
      )}

      {/* FLOATING PANELS (Full-bleed absolute overlay so left/top are relative to the workspace, NEVER clipped off-right!) */}
      <div
        className={`absolute inset-0 pointer-events-none z-40 transition-opacity duration-300 ease-out ${
          zenMode ? 'opacity-0' : 'opacity-100'
        }`}
      >
        {!zenMode &&
          floatingPanels.map((p) => (
            <PanelChrome key={p.id} panel={p} containerRef={containerRef} />
          ))}
      </div>

      {/* Drag-to-Dock Edge Drop Zone Highlights */}
      {dropHighlightSide === 'left' && (
        <div
          className="absolute left-2 top-2 bottom-2 w-24 rounded-2xl border-2 border-dashed pointer-events-none z-50 flex items-center justify-center text-xs font-bold"
          style={{
            borderColor: 'var(--accent)',
            background: 'var(--accent-soft)',
            color: 'var(--accent)',
          }}
        >
          Dock Left
        </div>
      )}
      {dropHighlightSide === 'right' && (
        <div
          className="absolute right-2 top-2 bottom-2 w-24 rounded-2xl border-2 border-dashed pointer-events-none z-50 flex items-center justify-center text-xs font-bold"
          style={{
            borderColor: 'var(--accent)',
            background: 'var(--accent-soft)',
            color: 'var(--accent)',
          }}
        >
          Dock Right
        </div>
      )}

      {/* Subtle Tab Focus-Mode Indicator Pill (auto-hides cleanly after 2.8s!) */}
      <button
        type="button"
        onClick={toggleZenMode}
        className={`fixed bottom-4 right-4 z-50 glass-panel px-3.5 py-1.5 rounded-full text-[11px] font-semibold shadow-lg transition-all duration-400 ease-out hover:opacity-95 ${
          zenMode && showZenPill
            ? 'opacity-100 translate-y-0 pointer-events-auto'
            : 'opacity-0 translate-y-3 pointer-events-none'
        }`}
        style={{ background: 'var(--bg-surface)', color: 'var(--accent)' }}
      >
        Focus Mode • Press Tab to show panels
      </button>
    </div>
  );
};
