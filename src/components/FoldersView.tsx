import React, { useEffect, useState } from 'react';
import {
  Copy,
  Download,
  Edit2,
  FolderHeart,
  FolderInput,
  FolderPlus,
  MoreVertical,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useCanvasStore } from '../store/useCanvasStore';
import { FolderDecorModal } from './FolderDecorModal';
import { parseSparkieProject } from '../utils/sparkieFile';
import type { BoardSummary, StudioFolder } from '../types/canvas';

export const FoldersView: React.FC = () => {
  const currentBoardId = useCanvasStore((s) => s.boardId);
  const boardsList = useCanvasStore((s) => s.boardsList);
  const studioFolders = useCanvasStore((s) => s.studioFolders);
  const loadBoardById = useCanvasStore((s) => s.loadBoardById);
  const createNewBoard = useCanvasStore((s) => s.createNewBoard);
  const duplicateBoardById = useCanvasStore((s) => s.duplicateBoardById);
  const deleteBoardById = useCanvasStore((s) => s.deleteBoardById);
  const renameBoardById = useCanvasStore((s) => s.renameBoardById);
  const setBoardFolder = useCanvasStore((s) => s.setBoardFolder);
  const saveStudioFolder = useCanvasStore((s) => s.saveStudioFolder);
  const deleteStudioFolder = useCanvasStore((s) => s.deleteStudioFolder);
  const saveToSparkieFile = useCanvasStore((s) => s.saveToSparkieFile);
  const openSparkieFile = useCanvasStore((s) => s.openSparkieFile);
  const importSparkieProject = useCanvasStore((s) => s.importSparkieProject);
  const showToast = useCanvasStore((s) => s.showToast);

  // Refresh boards and folders lists on mount
  useEffect(() => {
    void useCanvasStore.getState().refreshBoardsList();
    void useCanvasStore.getState().refreshStudioFolders();
  }, []);

  // Active folder filter: 'all' | 'unorganized' | folderId
  const [selectedFolderId, setSelectedFolderId] = useState<string>('all');
  const [decorModalOpen, setDecorModalOpen] = useState(false);
  const [editingFolder, setEditingFolder] = useState<StudioFolder | null>(null);
  const [menuOpenBoardId, setMenuOpenBoardId] = useState<string | null>(null);
  const [folderPickerBoardId, setFolderPickerBoardId] = useState<string | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => void;
  } | null>(null);
  const [renameDialog, setRenameDialog] = useState<{
    boardId: string;
    value: string;
  } | null>(null);

  const safeBoardsList = Array.isArray(boardsList) ? boardsList : [];
  const safeStudioFolders = Array.isArray(studioFolders) ? studioFolders : [];

  // Filter boards based on selected folder tab
  const filteredBoards = safeBoardsList.filter((b) => {
    if (!b) return false;
    if (selectedFolderId === 'all') return true;
    if (selectedFolderId === 'unorganized') return !b.folderId;
    return b.folderId === selectedFolderId;
  });

  const activeFolder = safeStudioFolders.find((f) => f && f.id === selectedFolderId);

  const handleCreateFolder = () => {
    setEditingFolder(null);
    setDecorModalOpen(true);
  };

  const handleEditFolder = (folder: StudioFolder, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setEditingFolder(folder);
    setDecorModalOpen(true);
  };

  const handleDeleteFolder = (folderId: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const folderName = safeStudioFolders.find((f) => f.id === folderId)?.name || 'this folder';
    setConfirmDialog({
      title: `Delete "${folderName}"?`,
      message: 'Boards inside will stay safe and move to Unorganized.',
      confirmLabel: 'Delete Folder',
      onConfirm: () => {
        void deleteStudioFolder(folderId);
        if (selectedFolderId === folderId) {
          setSelectedFolderId('all');
        }
      },
    });
  };

  const handleCreateNewBoard = async () => {
    const folderId =
      selectedFolderId !== 'all' && selectedFolderId !== 'unorganized'
        ? selectedFolderId
        : null;
    await createNewBoard('Untitled Studio Board', folderId);
  };

  const handleExportBoard = async (board: BoardSummary, e: React.MouseEvent) => {
    e.stopPropagation();
    if (board.id !== currentBoardId) {
      await loadBoardById(board.id);
    }
    await saveToSparkieFile(true);
  };

  const handleDropSparkie = async (e: React.DragEvent) => {
    e.preventDefault();
    const files = Array.from(e.dataTransfer.files).filter(
      (f) =>
        f.name.toLowerCase().endsWith('.sparkie') ||
        (f.name.toLowerCase().endsWith('.json') && f.type === 'application/json')
    );
    if (files.length === 0) return;
    try {
      const file = files[0];
      const text = await file.text();
      const project = parseSparkieProject(text);
      await importSparkieProject(project, file.name);
    } catch (err: any) {
      showToast(err?.message || 'Could not import .sparkie file');
    }
  };

  const formatRelativeTime = (timestamp?: number) => {
    if (!timestamp || typeof timestamp !== 'number' || isNaN(timestamp)) return 'recently';
    const diff = Math.max(0, Date.now() - timestamp);
    const minutes = Math.floor(diff / 60000);
    if (minutes < 1) return 'just now';
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  };

  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDropSparkie}
      className="flex-1 w-full h-full overflow-y-auto p-6 md:p-8"
      style={{ background: 'var(--bg-canvas)' }}
    >
      <div className="max-w-6xl mx-auto flex flex-col gap-6">
        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight flex items-center gap-2">
              <FolderHeart size={20} style={{ color: 'var(--accent)' }} />
              <span>Studio Folders</span>
            </h1>
            <p className="text-xs mt-0.5 opacity-70" style={{ color: 'var(--text-muted)' }}>
              Organize moodboards, OC sheets, and studies with decoratable folders & .sparkie projects
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void openSparkieFile()}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition-all hover:opacity-90 shadow-2xs"
              style={{
                background: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-main)',
              }}
              title="Open or Import .sparkie Project (Ctrl+O)"
            >
              <Upload size={13} style={{ color: 'var(--accent)' }} />
              <span>Import .sparkie</span>
            </button>

            <button
              type="button"
              onClick={handleCreateFolder}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition-all hover:opacity-90 shadow-2xs"
              style={{
                background: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-main)',
              }}
            >
              <FolderPlus size={13} style={{ color: 'var(--accent)' }} />
              <span>New Folder</span>
            </button>

            <button
              type="button"
              onClick={handleCreateNewBoard}
              className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white flex items-center gap-1.5 shadow-xs hover:opacity-90"
              style={{ background: 'var(--accent)' }}
            >
              <Plus size={14} />
              <span>New Board</span>
            </button>
          </div>
        </div>

        {/* Folder Filter Pill Strip */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
          <button
            type="button"
            onClick={() => setSelectedFolderId('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium shrink-0 transition-all border ${
              selectedFolderId === 'all'
                ? 'font-semibold shadow-xs'
                : 'opacity-75 hover:opacity-100'
            }`}
            style={{
              background: selectedFolderId === 'all' ? '#FFE8F0' : 'var(--bg-surface)',
              borderColor: selectedFolderId === 'all' ? 'var(--accent)' : 'var(--border-subtle)',
              color: selectedFolderId === 'all' ? '#3D2530' : 'var(--text-muted)',
            }}
          >
            ✦ All Boards ({boardsList.length})
          </button>

          <button
            type="button"
            onClick={() => setSelectedFolderId('unorganized')}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium shrink-0 transition-all border ${
              selectedFolderId === 'unorganized'
                ? 'font-semibold shadow-xs'
                : 'opacity-75 hover:opacity-100'
            }`}
            style={{
              background: selectedFolderId === 'unorganized' ? '#FFE8F0' : 'var(--bg-surface)',
              borderColor:
                selectedFolderId === 'unorganized' ? 'var(--accent)' : 'var(--border-subtle)',
              color: selectedFolderId === 'unorganized' ? '#3D2530' : 'var(--text-muted)',
            }}
          >
            📁 Unorganized ({boardsList.filter((b) => !b.folderId).length})
          </button>

          {studioFolders.map((f) => {
            const count = boardsList.filter((b) => b.folderId === f.id).length;
            const isSel = selectedFolderId === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setSelectedFolderId(f.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium shrink-0 flex items-center gap-1.5 transition-all border ${
                  isSel ? 'font-semibold shadow-xs ring-1 ring-[#E57399]/40' : 'opacity-85 hover:opacity-100'
                }`}
                style={{
                  background: isSel ? f.tint : 'var(--bg-surface)',
                  borderColor: isSel ? 'rgba(0,0,0,0.1)' : 'var(--border-subtle)',
                  color: '#3D2530',
                }}
              >
                <span>{f.sticker}</span>
                <span>{f.name}</span>
                <span className="text-[10px] opacity-70">({count})</span>
              </button>
            );
          })}
        </div>

        {/* Selected Folder Banner (If a specific folder is active) */}
        {activeFolder && (
          <div
            className="rounded-3xl p-4 border flex items-center justify-between shadow-2xs relative overflow-hidden"
            style={{
              backgroundColor: activeFolder.tint,
              borderColor: 'rgba(0,0,0,0.08)',
            }}
          >
            <div className="flex items-center gap-3">
              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center text-2xl shadow-xs"
                style={{
                  background: activeFolder.coverImage
                    ? `url(${activeFolder.coverImage}) center / cover no-repeat`
                    : 'rgba(255,255,255,0.7)',
                }}
              >
                {!activeFolder.coverImage && activeFolder.sticker}
              </div>
              <div>
                <h2 className="text-sm font-bold text-[#3D2530] flex items-center gap-1.5">
                  <span>{activeFolder.sticker}</span>
                  <span>{activeFolder.name}</span>
                </h2>
                <span className="text-[11px] opacity-75 text-[#3D2530]">
                  {filteredBoards.length} board{filteredBoards.length !== 1 ? 's' : ''} in this folder
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={(e) => handleEditFolder(activeFolder, e)}
                className="px-2.5 py-1.5 rounded-xl text-xs font-medium bg-white/80 hover:bg-white text-[#3D2530] flex items-center gap-1 shadow-2xs transition-colors"
              >
                <Edit2 size={12} />
                <span>Decorate</span>
              </button>
              <button
                type="button"
                onClick={(e) => handleDeleteFolder(activeFolder.id, e)}
                className="p-1.5 rounded-xl text-xs font-medium bg-white/60 hover:bg-red-50 text-red-600 transition-colors"
                title="Delete Folder"
              >
                <Trash2 size={13} />
              </button>
            </div>
          </div>
        )}

        {/* Boards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {filteredBoards.map((b) => {
            const isActive = b.id === currentBoardId;
            const folder = studioFolders.find((f) => f.id === b.folderId);

            return (
              <div
                key={b.id}
                onClick={() => void loadBoardById(b.id)}
                className={`group text-left rounded-3xl p-3 border transition-all cursor-pointer hover:-translate-y-1 shadow-2xs relative flex flex-col justify-between ${
                  isActive ? 'ring-2 ring-[#E57399]/40' : ''
                }`}
                style={{
                  background: isActive ? '#FFE8F0' : 'var(--bg-surface)',
                  borderColor: isActive ? 'var(--accent)' : 'var(--border-subtle)',
                  color: 'var(--text-main)',
                }}
              >
                <div>
                  {/* Card Thumbnail / Preview Banner */}
                  <div
                    className="h-32 rounded-2xl mb-3 flex items-center justify-center relative overflow-hidden shadow-inner border border-black/5"
                    style={{
                      background: b.thumbnailUrl
                        ? `url("${b.thumbnailUrl}") center / cover no-repeat`
                        : 'linear-gradient(135deg, #FFD6E5 0%, #E57399 65%, #7D4E65 100%)',
                    }}
                  >
                    {!b.thumbnailUrl && <Sparkles size={28} className="text-white/85" />}

                    {/* Active & Disk Link Badges */}
                    <div className="absolute top-2 left-2 flex items-center gap-1">
                      {isActive && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/90 font-bold text-[#3D2530] shadow-2xs">
                          Active
                        </span>
                      )}
                      {b.filePath && (
                        <span
                          className="text-[10px] px-1.5 py-0.5 rounded-full bg-black/60 text-white font-medium shadow-2xs"
                          title={`Saved as ${b.filePath}`}
                        >
                          .sparkie
                        </span>
                      )}
                    </div>

                    {/* Folder Badge if present */}
                    {folder && (
                      <span
                        className="absolute bottom-2 left-2 text-[10px] px-2 py-0.5 rounded-md font-semibold text-[#3D2530] shadow-2xs"
                        style={{ backgroundColor: folder.tint }}
                      >
                        {folder.sticker} {folder.name}
                      </span>
                    )}

                    {/* Quick Export Button on Hover */}
                    <button
                      type="button"
                      onClick={(e) => handleExportBoard(b, e)}
                      className="absolute top-2 right-2 w-7 h-7 rounded-xl bg-white/90 hover:bg-white text-[#3D2530] flex items-center justify-center shadow-xs opacity-0 group-hover:opacity-100 transition-opacity"
                      title="Export as .sparkie"
                    >
                      <Download size={13} />
                    </button>
                  </div>

                  {/* Card Title & Info */}
                  <div className="px-1 mb-2">
                    <div className="flex items-center justify-between gap-1">
                      <h3 className="text-sm font-bold truncate">{b.name}</h3>
                      <div className="relative">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setMenuOpenBoardId(menuOpenBoardId === b.id ? null : b.id);
                          }}
                          className="w-6 h-6 rounded-lg flex items-center justify-center hover:bg-black/5 opacity-60 hover:opacity-100 transition-opacity"
                        >
                          <MoreVertical size={13} />
                        </button>

                        {/* 3-Dot Dropdown Menu */}
                        {menuOpenBoardId === b.id && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="absolute right-0 top-7 z-20 w-40 rounded-2xl p-1.5 border shadow-xl flex flex-col gap-0.5"
                            style={{
                              background: 'var(--bg-surface)',
                              borderColor: 'var(--border-subtle)',
                            }}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setRenameDialog({ boardId: b.id, value: b.name });
                                setMenuOpenBoardId(null);
                              }}
                              className="px-2.5 py-1.5 rounded-xl text-xs text-left hover:bg-black/5 flex items-center gap-1.5"
                            >
                              <Edit2 size={12} />
                              <span>Rename</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setFolderPickerBoardId(folderPickerBoardId === b.id ? null : b.id);
                              }}
                              className="px-2.5 py-1.5 rounded-xl text-xs text-left hover:bg-black/5 flex items-center gap-1.5"
                            >
                              <FolderInput size={12} />
                              <span>Move to Folder...</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                void duplicateBoardById(b.id);
                                setMenuOpenBoardId(null);
                              }}
                              className="px-2.5 py-1.5 rounded-xl text-xs text-left hover:bg-black/5 flex items-center gap-1.5"
                            >
                              <Copy size={12} />
                              <span>Duplicate</span>
                            </button>

                            <button
                              type="button"
                              onClick={(e) => {
                                void handleExportBoard(b, e);
                                setMenuOpenBoardId(null);
                              }}
                              className="px-2.5 py-1.5 rounded-xl text-xs text-left hover:bg-black/5 flex items-center gap-1.5"
                            >
                              <Download size={12} />
                              <span>Export .sparkie</span>
                            </button>

                            <div className="h-[1px] my-1 bg-black/5" />

                            <button
                              type="button"
                              onClick={() => {
                                setMenuOpenBoardId(null);
                                setConfirmDialog({
                                  title: `Delete "${b.name}"?`,
                                  message: 'This board and its local sketches will be permanently removed.',
                                  confirmLabel: 'Delete Board',
                                  onConfirm: () => {
                                    void deleteBoardById(b.id);
                                  },
                                });
                              }}
                              className="px-2.5 py-1.5 rounded-xl text-xs text-left text-red-500 hover:bg-red-50 flex items-center gap-1.5"
                            >
                              <Trash2 size={12} />
                              <span>Delete</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Folder Picker Submenu */}
                    {folderPickerBoardId === b.id && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="mt-2 p-2 rounded-2xl border text-xs shadow-md space-y-1"
                        style={{
                          background: 'var(--bg-canvas)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        <span className="block text-[10px] font-semibold opacity-60 mb-1">
                          Select Folder:
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            void setBoardFolder(b.id, null);
                            setFolderPickerBoardId(null);
                            setMenuOpenBoardId(null);
                          }}
                          className="w-full text-left px-2 py-1 rounded-lg hover:bg-black/5 text-[11px]"
                        >
                          None (Unorganized)
                        </button>
                        {studioFolders.map((sf) => (
                          <button
                            key={sf.id}
                            type="button"
                            onClick={() => {
                              void setBoardFolder(b.id, sf.id);
                              setFolderPickerBoardId(null);
                              setMenuOpenBoardId(null);
                            }}
                            className="w-full text-left px-2 py-1 rounded-lg hover:bg-black/5 text-[11px] flex items-center gap-1"
                          >
                            <span>{sf.sticker}</span>
                            <span>{sf.name}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Card Footer */}
                <div className="px-1 pt-1 border-t border-black/5 flex items-center justify-between text-[11px] opacity-65">
                  <span>{b.itemCount ?? 0} items</span>
                  <span>{formatRelativeTime(b.updatedAt)}</span>
                </div>
              </div>
            );
          })}

          {/* Add New Board Card */}
          <div
            onClick={() => void handleCreateNewBoard()}
            className="rounded-3xl p-3 border border-dashed flex flex-col items-center justify-center gap-2 min-h-[190px] cursor-pointer hover:opacity-85 transition-opacity"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
          >
            <div
              className="w-10 h-10 rounded-2xl flex items-center justify-center"
              style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <Plus size={18} />
            </div>
            <span className="text-xs font-semibold">Add Board</span>
            <span className="text-[10px] opacity-75">New blank canvas, moodboard or sketchbook</span>
          </div>
        </div>
      </div>

      {/* Folder Decorator Modal */}
      <FolderDecorModal
        isOpen={decorModalOpen}
        folder={editingFolder}
        onClose={() => setDecorModalOpen(false)}
        onSave={(folder) => {
          void saveStudioFolder(folder);
        }}
      />

      {/* Sparkie-Themed Delete Confirmation Modal */}
      {confirmDialog && (
        <div
          onClick={() => setConfirmDialog(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 backdrop-blur-[2px] p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-80 rounded-3xl border shadow-2xl p-5 flex flex-col gap-3.5 sparkie-card-pop"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-start gap-3">
              <div
                className="w-9 h-9 rounded-2xl flex items-center justify-center shrink-0"
                style={{ background: 'rgba(239, 68, 68, 0.12)', color: '#EF4444' }}
              >
                <Trash2 size={16} />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold leading-snug break-words" style={{ color: 'var(--text-main)' }}>
                  {confirmDialog.title}
                </h3>
                <p className="text-[11px] leading-relaxed mt-1" style={{ color: 'var(--text-muted)' }}>
                  {confirmDialog.message}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                className="px-3.5 py-1.5 rounded-xl text-xs font-semibold border hover:opacity-85 transition-opacity"
                style={{
                  background: 'var(--bg-canvas)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-main)',
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  confirmDialog.onConfirm();
                  setConfirmDialog(null);
                }}
                className="px-3.5 py-1.5 rounded-xl text-xs font-bold text-white hover:opacity-90 transition-opacity"
                style={{ background: '#EF4444' }}
              >
                {confirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sparkie-Themed Board Rename Modal */}
      {renameDialog && (
        <div
          onClick={() => setRenameDialog(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 backdrop-blur-[2px] p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              if (renameDialog.value.trim()) {
                void renameBoardById(renameDialog.boardId, renameDialog.value.trim());
              }
              setRenameDialog(null);
            }}
            className="w-80 rounded-3xl border shadow-2xl p-5 flex flex-col gap-3.5 sparkie-card-pop"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <h3 className="text-sm font-bold" style={{ color: 'var(--text-main)' }}>
              Rename Studio Board
            </h3>
            <input
              type="text"
              autoFocus
              value={renameDialog.value}
              onChange={(e) => setRenameDialog({ ...renameDialog, value: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border text-xs font-medium outline-none"
              style={{
                background: 'var(--bg-canvas)',
                borderColor: 'var(--accent)',
                color: 'var(--text-main)',
              }}
              placeholder="Board name..."
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenameDialog(null)}
                className="px-3.5 py-1.5 rounded-xl text-xs font-semibold border hover:opacity-85"
                style={{
                  background: 'var(--bg-canvas)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-main)',
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-xl text-xs font-bold text-white hover:opacity-90"
                style={{ background: 'var(--accent)' }}
              >
                Save Name
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
