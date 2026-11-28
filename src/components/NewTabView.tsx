import React, { useState } from 'react';
import {
  CopyPlus,
  FilePlus2,
  FolderHeart,
  FolderOpen,
  Sparkles,
} from 'lucide-react';
import { useCanvasStore } from '../store/useCanvasStore';

export const NewTabView: React.FC = () => {
  const boardName = useCanvasStore((s) => s.boardName);
  const studioFolders = useCanvasStore((s) => s.studioFolders);
  const createNewBoard = useCanvasStore((s) => s.createNewBoard);
  const addViewTabOfCurrentCanvas = useCanvasStore((s) => s.addViewTabOfCurrentCanvas);
  const openSparkieFile = useCanvasStore((s) => s.openSparkieFile);
  const setActiveTab = useCanvasStore((s) => s.setActiveTab);

  const [newName, setNewName] = useState('');
  const [selectedFolderId, setSelectedFolderId] = useState<string>('');
  const safeFolders = Array.isArray(studioFolders) ? studioFolders : [];

  const handleCreateNewCanvas = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const title = newName.trim() || `Studio Board ${Date.now().toString(36).slice(-3).toUpperCase()}`;
    await createNewBoard(title, selectedFolderId || null);
  };

  return (
    <div
      className="flex-1 w-full h-full overflow-y-auto flex items-center justify-center p-6 md:p-10 select-none"
      style={{ background: 'var(--bg-canvas)' }}
    >
      <div className="w-full max-w-2xl flex flex-col gap-6">
        {/* Header */}
        <div className="text-center flex flex-col items-center gap-2">
          <div
            className="w-11 h-11 rounded-2xl flex items-center justify-center shadow-sm"
            style={{ background: 'var(--accent)', color: '#FFFFFF' }}
          >
            <Sparkles size={20} />
          </div>
          <h1
            className="text-xl font-bold tracking-tight"
            style={{ color: 'var(--text-main)' }}
          >
            Open a New Tab
          </h1>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Start a fresh canvas on the default template, or open another view of your current artwork.
          </p>
        </div>

        {/* Two Primary Choice Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Option 1: New Blank Canvas (Default Template) */}
          <form
            onSubmit={handleCreateNewCanvas}
            className="rounded-3xl p-5 border shadow-xs flex flex-col justify-between gap-4 transition-all hover:shadow-md"
            style={{
              background: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-main)',
            }}
          >
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2.5">
                <div
                  className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0"
                  style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  <FilePlus2 size={18} />
                </div>
                <div>
                  <h2 className="text-sm font-bold">New Canvas</h2>
                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Default Sparkie template
                  </p>
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Board name (optional)..."
                  className="w-full px-3 py-2 rounded-xl text-xs border outline-none transition-all focus:ring-2 focus:ring-[#E57399]/30"
                  style={{
                    background: 'var(--bg-canvas)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-main)',
                  }}
                />

                {safeFolders.length > 0 && (
                  <select
                    value={selectedFolderId}
                    onChange={(e) => setSelectedFolderId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl text-xs border outline-none"
                    style={{
                      background: 'var(--bg-canvas)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-main)',
                    }}
                  >
                    <option value="">No folder (Unorganized)</option>
                    {safeFolders.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.sticker} {f.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl text-xs font-semibold text-white shadow-xs hover:opacity-90 transition-opacity flex items-center justify-center gap-1.5"
              style={{ background: 'var(--accent)' }}
            >
              <FilePlus2 size={14} />
              <span>Create New Canvas</span>
            </button>
          </form>

          {/* Option 2: New View of Same Canvas */}
          <div
            className="rounded-3xl p-5 border shadow-xs flex flex-col justify-between gap-4 transition-all hover:shadow-md"
            style={{
              background: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-main)',
            }}
          >
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2.5">
                <div
                  className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0"
                  style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  <CopyPlus size={18} />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold">New View of Canvas</h2>
                  <p className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                    Same artwork, independent zoom & pan
                  </p>
                </div>
              </div>

              <div
                className="rounded-2xl p-3 border text-xs leading-relaxed"
                style={{
                  background: 'var(--bg-canvas)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-muted)',
                }}
              >
                Opens a second tab of{' '}
                <span className="font-semibold" style={{ color: 'var(--text-main)' }}>
                  {boardName}
                </span>{' '}
                so you can keep one tab zoomed in for details and another zoomed out to check the full piece.
              </div>
            </div>

            <button
              type="button"
              onClick={addViewTabOfCurrentCanvas}
              className="w-full py-2.5 rounded-xl text-xs font-semibold border hover:opacity-90 transition-all flex items-center justify-center gap-1.5"
              style={{
                background: 'var(--accent-soft)',
                borderColor: 'var(--accent)',
                color: 'var(--accent)',
              }}
            >
              <CopyPlus size={14} />
              <span>Open New View</span>
            </button>
          </div>
        </div>

        {/* Secondary Quick Links */}
        <div className="flex items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => void openSparkieFile()}
            className="px-3.5 py-2 rounded-xl text-xs font-medium border flex items-center gap-1.5 hover:opacity-85 transition-opacity"
            style={{
              background: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-main)',
            }}
          >
            <FolderOpen size={13} style={{ color: 'var(--accent)' }} />
            <span>Open .sparkie File</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('folders')}
            className="px-3.5 py-2 rounded-xl text-xs font-medium border flex items-center gap-1.5 hover:opacity-85 transition-opacity"
            style={{
              background: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-main)',
            }}
          >
            <FolderHeart size={13} style={{ color: 'var(--accent)' }} />
            <span>Studio Folders</span>
          </button>
        </div>
      </div>
    </div>
  );
};
