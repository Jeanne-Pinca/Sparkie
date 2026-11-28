import { create } from 'zustand';

export type PanelId = 'toolbox' | 'toolProperty' | 'colorStudio' | 'layers';
export type DockSide = 'left' | 'right' | 'floating';

export interface PanelConfig {
  id: PanelId;
  title: string;
  visible: boolean;
  dock: DockSide;
  order: number;
  x: number;
  y: number;
  width: number;
  collapsed: boolean;
}

export interface WorkspaceSnapshot {
  panels: Record<PanelId, PanelConfig>;
  leftDockWidth: number;
  rightDockWidth: number;
  leftDockCollapsed: boolean;
  rightDockCollapsed: boolean;
}

export interface WorkspacePreset {
  id: string;
  name: string;
  description: string;
  builtIn?: boolean;
  snapshot: WorkspaceSnapshot;
}

const STORAGE_KEY = 'sparkie_workspace_v1';

export const BUILT_IN_PRESETS: WorkspacePreset[] = [
  {
    id: 'csp',
    name: 'CSP Studio',
    description: 'Left: Toolbox & Tool Property • Right: Color Wheel & Layers',
    builtIn: true,
    snapshot: {
      leftDockWidth: 224,
      rightDockWidth: 268,
      leftDockCollapsed: false,
      rightDockCollapsed: false,
      panels: {
        toolbox: {
          id: 'toolbox',
          title: 'Toolbox',
          visible: true,
          dock: 'left',
          order: 0,
          x: 16,
          y: 68,
          width: 220,
          collapsed: false,
        },
        toolProperty: {
          id: 'toolProperty',
          title: 'Tool Property',
          visible: true,
          dock: 'left',
          order: 1,
          x: 16,
          y: 340,
          width: 220,
          collapsed: false,
        },
        colorStudio: {
          id: 'colorStudio',
          title: 'Color Wheel',
          visible: true,
          dock: 'right',
          order: 0,
          x: 880,
          y: 68,
          width: 264,
          collapsed: false,
        },
        layers: {
          id: 'layers',
          title: 'Layers',
          visible: true,
          dock: 'right',
          order: 1,
          x: 880,
          y: 380,
          width: 268,
          collapsed: false,
        },
      },
    },
  },
  {
    id: 'lefthanded',
    name: 'Left-Handed Studio',
    description: 'Mirrored CSP layout so your stylus never covers your tools',
    builtIn: true,
    snapshot: {
      leftDockWidth: 268,
      rightDockWidth: 224,
      leftDockCollapsed: false,
      rightDockCollapsed: false,
      panels: {
        colorStudio: {
          id: 'colorStudio',
          title: 'Color Wheel',
          visible: true,
          dock: 'left',
          order: 0,
          x: 16,
          y: 68,
          width: 264,
          collapsed: false,
        },
        layers: {
          id: 'layers',
          title: 'Layers',
          visible: true,
          dock: 'left',
          order: 1,
          x: 16,
          y: 380,
          width: 268,
          collapsed: false,
        },
        toolbox: {
          id: 'toolbox',
          title: 'Toolbox',
          visible: true,
          dock: 'right',
          order: 0,
          x: 920,
          y: 68,
          width: 220,
          collapsed: false,
        },
        toolProperty: {
          id: 'toolProperty',
          title: 'Tool Property',
          visible: true,
          dock: 'right',
          order: 1,
          x: 920,
          y: 340,
          width: 220,
          collapsed: false,
        },
      },
    },
  },
  {
    id: 'minimal',
    name: 'Sparkie Minimal',
    description: 'Compact floating Toolbox for maximum PureRef & canvas space',
    builtIn: true,
    snapshot: {
      leftDockWidth: 216,
      rightDockWidth: 264,
      leftDockCollapsed: false,
      rightDockCollapsed: false,
      panels: {
        toolbox: {
          id: 'toolbox',
          title: 'Toolbox',
          visible: true,
          dock: 'floating',
          order: 0,
          x: 16,
          y: 72,
          width: 216,
          collapsed: false,
        },
        toolProperty: {
          id: 'toolProperty',
          title: 'Tool Property',
          visible: false,
          dock: 'floating',
          order: 1,
          x: 16,
          y: 350,
          width: 220,
          collapsed: false,
        },
        colorStudio: {
          id: 'colorStudio',
          title: 'Color Wheel',
          visible: false,
          dock: 'floating',
          order: 0,
          x: 880,
          y: 72,
          width: 264,
          collapsed: false,
        },
        layers: {
          id: 'layers',
          title: 'Layers',
          visible: false,
          dock: 'right',
          order: 1,
          x: 880,
          y: 72,
          width: 268,
          collapsed: false,
        },
      },
    },
  },
];

function cloneSnapshot(snap: WorkspaceSnapshot): WorkspaceSnapshot {
  return JSON.parse(JSON.stringify(snap)) as WorkspaceSnapshot;
}

interface PersistedWorkspace {
  activePresetId: string;
  snapshot: WorkspaceSnapshot;
  customPresets: WorkspacePreset[];
}

function loadPersisted(): PersistedWorkspace | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedWorkspace;
    if (!parsed?.snapshot?.panels?.toolbox) return null;
    return parsed;
  } catch {
    return null;
  }
}

function savePersisted(data: PersistedWorkspace) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore quota errors
  }
}

interface WorkspaceState extends WorkspaceSnapshot {
  activePresetId: string;
  customPresets: WorkspacePreset[];
  zenMode: boolean;
  draggingPanelId: PanelId | null;
  dropHighlightSide: 'left' | 'right' | null;

  toggleZenMode: () => void;
  setZenMode: (v: boolean) => void;
  togglePanelVisible: (id: PanelId) => void;
  setPanelVisible: (id: PanelId, visible: boolean) => void;
  togglePanelCollapsed: (id: PanelId) => void;
  movePanelFloating: (id: PanelId, x: number, y: number) => void;
  dockPanel: (id: PanelId, dock: DockSide, x?: number, y?: number) => void;
  reorderDockedPanel: (id: PanelId, targetId: PanelId) => void;
  setLeftDockWidth: (w: number) => void;
  setRightDockWidth: (w: number) => void;
  toggleLeftDockCollapsed: () => void;
  toggleRightDockCollapsed: () => void;
  setDraggingPanel: (id: PanelId | null, dropSide?: 'left' | 'right' | null) => void;
  applyPreset: (presetId: string) => void;
  saveCustomPreset: (name: string) => void;
  deleteCustomPreset: (presetId: string) => void;
  recallFloatingPanels: () => void;
  resetWorkspace: () => void;
}

const persisted = typeof window !== 'undefined' ? loadPersisted() : null;
const initialSnap = persisted?.snapshot ?? cloneSnapshot(BUILT_IN_PRESETS[0].snapshot);

function persistState(s: WorkspaceState) {
  savePersisted({
    activePresetId: s.activePresetId,
    customPresets: s.customPresets,
    snapshot: {
      panels: s.panels,
      leftDockWidth: s.leftDockWidth,
      rightDockWidth: s.rightDockWidth,
      leftDockCollapsed: s.leftDockCollapsed,
      rightDockCollapsed: s.rightDockCollapsed,
    },
  });
}

export const useWorkspaceStore = create<WorkspaceState>((set, get) => ({
  ...initialSnap,
  activePresetId: persisted?.activePresetId ?? 'csp',
  customPresets: persisted?.customPresets ?? [],
  zenMode: false,
  draggingPanelId: null,
  dropHighlightSide: null,

  toggleZenMode: () => set((s) => ({ zenMode: !s.zenMode })),
  setZenMode: (zenMode) => set({ zenMode }),

  togglePanelVisible: (id) => {
    set((s) => {
      const p = s.panels[id];
      const nextVisible = !p.visible;
      const winW = typeof window !== 'undefined' ? window.innerWidth : 1200;
      const winH = typeof window !== 'undefined' ? window.innerHeight : 800;
      const safeX = Math.max(16, Math.min(winW - Math.max(200, p.width), p.x));
      const safeY = Math.max(56, Math.min(winH - 220, p.y));
      return {
        panels: {
          ...s.panels,
          [id]: {
            ...p,
            visible: nextVisible,
            ...(nextVisible && p.dock === 'floating' ? { x: safeX, y: safeY } : {}),
          },
        },
        zenMode: false,
      };
    });
    persistState(get());
  },

  recallFloatingPanels: () => {
    set((s) => {
      const nextPanels = { ...s.panels };
      let offset = 0;
      (Object.keys(nextPanels) as PanelId[]).forEach((pid) => {
        const p = nextPanels[pid];
        if (p.dock === 'floating' || !p.visible) {
          nextPanels[pid] = {
            ...p,
            visible: true,
            collapsed: false,
            ...(p.dock === 'floating'
              ? { x: 80 + offset * 36, y: 56 + offset * 32 }
              : {}),
          };
          if (p.dock === 'floating') offset += 1;
        }
      });
      return {
        panels: nextPanels,
        zenMode: false,
        leftDockCollapsed: false,
        rightDockCollapsed: false,
      };
    });
    persistState(get());
  },

  setPanelVisible: (id, visible) => {
    set((s) => ({
      panels: {
        ...s.panels,
        [id]: { ...s.panels[id], visible },
      },
    }));
    persistState(get());
  },

  togglePanelCollapsed: (id) => {
    set((s) => ({
      panels: {
        ...s.panels,
        [id]: { ...s.panels[id], collapsed: !s.panels[id].collapsed },
      },
    }));
    persistState(get());
  },

  movePanelFloating: (id, x, y) => {
    set((s) => ({
      panels: {
        ...s.panels,
        [id]: {
          ...s.panels[id],
          dock: 'floating',
          x: Math.max(8, x),
          y: Math.max(54, y),
        },
      },
    }));
    persistState(get());
  },

  dockPanel: (id, dock, x, y) => {
    set((s) => {
      const sameDock = Object.values(s.panels).filter((p) => p.dock === dock && p.id !== id);
      const nextOrder = sameDock.length;
      return {
        panels: {
          ...s.panels,
          [id]: {
            ...s.panels[id],
            dock,
            visible: true,
            order: dock === 'floating' ? s.panels[id].order : nextOrder,
            x: x !== undefined ? Math.max(8, x) : s.panels[id].x,
            y: y !== undefined ? Math.max(54, y) : s.panels[id].y,
          },
        },
        leftDockCollapsed: dock === 'left' ? false : s.leftDockCollapsed,
        rightDockCollapsed: dock === 'right' ? false : s.rightDockCollapsed,
      };
    });
    persistState(get());
  },

  reorderDockedPanel: (id, targetId) => {
    if (id === targetId) return;
    set((s) => {
      const target = s.panels[targetId];
      const dock = target.dock;
      if (dock === 'floating') return s;
      const list = Object.values(s.panels)
        .filter((p) => p.dock === dock && p.id !== id)
        .sort((a, b) => a.order - b.order);
      const idx = list.findIndex((p) => p.id === targetId);
      list.splice(idx === -1 ? list.length : idx, 0, s.panels[id]);
      const nextPanels = { ...s.panels };
      list.forEach((p, i) => {
        nextPanels[p.id] = { ...nextPanels[p.id], dock, order: i };
      });
      return { panels: nextPanels };
    });
    persistState(get());
  },

  setLeftDockWidth: (w) => {
    set({ leftDockWidth: Math.min(340, Math.max(188, Math.round(w))) });
    persistState(get());
  },

  setRightDockWidth: (w) => {
    set({ rightDockWidth: Math.min(380, Math.max(220, Math.round(w))) });
    persistState(get());
  },

  toggleLeftDockCollapsed: () => {
    set((s) => ({ leftDockCollapsed: !s.leftDockCollapsed }));
    persistState(get());
  },

  toggleRightDockCollapsed: () => {
    set((s) => ({ rightDockCollapsed: !s.rightDockCollapsed }));
    persistState(get());
  },

  setDraggingPanel: (draggingPanelId, dropHighlightSide = null) =>
    set({ draggingPanelId, dropHighlightSide }),

  applyPreset: (presetId) => {
    const all = [...BUILT_IN_PRESETS, ...get().customPresets];
    const found = all.find((p) => p.id === presetId);
    if (!found) return;
    set({
      ...cloneSnapshot(found.snapshot),
      activePresetId: found.id,
      zenMode: false,
    });
    persistState(get());
  },

  saveCustomPreset: (name) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const s = get();
    const newPreset: WorkspacePreset = {
      id: `custom-${Date.now().toString(36)}`,
      name: trimmed,
      description: 'Custom saved studio layout',
      snapshot: cloneSnapshot({
        panels: s.panels,
        leftDockWidth: s.leftDockWidth,
        rightDockWidth: s.rightDockWidth,
        leftDockCollapsed: s.leftDockCollapsed,
        rightDockCollapsed: s.rightDockCollapsed,
      }),
    };
    set({
      customPresets: [...s.customPresets, newPreset],
      activePresetId: newPreset.id,
    });
    persistState(get());
  },

  deleteCustomPreset: (presetId) => {
    set((s) => ({
      customPresets: s.customPresets.filter((p) => p.id !== presetId),
      activePresetId: s.activePresetId === presetId ? 'csp' : s.activePresetId,
    }));
    persistState(get());
  },

  resetWorkspace: () => {
    set({
      ...cloneSnapshot(BUILT_IN_PRESETS[0].snapshot),
      activePresetId: 'csp',
      zenMode: false,
    });
    persistState(get());
  },
}));
