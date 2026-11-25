import React from 'react';
import { FolderHeart, Plus, Sparkles } from 'lucide-react';
import { useCanvasStore } from '../store/useCanvasStore';

export const FoldersView: React.FC = () => {
  const boardName = useCanvasStore((s) => s.boardName);
  const itemCount = useCanvasStore((s) => s.items.length);
  const setActiveTab = useCanvasStore((s) => s.setActiveTab);
  const showToast = useCanvasStore((s) => s.showToast);

  return (
    <div
      className="flex-1 w-full h-full overflow-y-auto p-8"
      style={{ background: 'var(--bg-canvas)' }}
    >
      <div className="max-w-4xl mx-auto flex flex-col gap-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-lg font-bold tracking-tight flex items-center gap-2">
              <FolderHeart size={18} style={{ color: 'var(--accent)' }} />
              <span>Studio Folders</span>
            </h1>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Organize moodboards, OC sheets, and studies — decoratable folder covers coming next!
            </p>
          </div>
          <button
            type="button"
            onClick={() => showToast('Multi-folder creation & custom covers coming in v0.2!')}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold text-white flex items-center gap-1.5 shadow-sm hover:opacity-90"
            style={{ background: 'var(--accent)' }}
          >
            <Plus size={14} />
            <span>New Folder</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
          {/* Active Studio Board Folder Card */}
          <button
            type="button"
            onClick={() => setActiveTab('canvas')}
            className="text-left rounded-3xl p-3 border transition-all hover:-translate-y-1 shadow-sm"
            style={{
              background: '#FFE8F0',
              borderColor: 'var(--accent)',
              color: '#3D2530',
            }}
          >
            <div
              className="h-28 rounded-2xl mb-3 flex items-center justify-center relative overflow-hidden"
              style={{
                background: 'linear-gradient(135deg, #FFD6E5 0%, #E57399 65%, #7D4E65 100%)',
              }}
            >
              <Sparkles size={28} className="text-white/90" />
              <span className="absolute top-2 right-2 text-xs px-2 py-0.5 rounded-full bg-white/80 font-semibold text-[#3D2530]">
                Active
              </span>
            </div>
            <div className="px-1 flex items-center justify-between">
              <span className="text-sm font-bold truncate">{boardName}</span>
              <span className="text-[11px] opacity-70">{itemCount} items</span>
            </div>
          </button>

          {/* Placeholder Preview Card */}
          <div
            onClick={() => showToast('Decoratable Folders & nested boards are queued for v0.2!')}
            className="rounded-3xl p-3 border border-dashed flex flex-col items-center justify-center gap-2 min-h-[176px] cursor-pointer hover:opacity-80"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
          >
            <div
              className="w-10 h-10 rounded-2xl flex items-center justify-center"
              style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <Plus size={18} />
            </div>
            <span className="text-xs font-semibold">Add Decoratable Folder</span>
            <span className="text-[10px] opacity-75">Custom cover, pastel tint & sticker</span>
          </div>
        </div>
      </div>
    </div>
  );
};
