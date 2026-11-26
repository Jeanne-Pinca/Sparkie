import React, { useEffect, useState } from 'react';
import { FolderHeart, Image as ImageIcon, Sparkles, X } from 'lucide-react';
import type { StudioFolder } from '../types/canvas';

interface FolderDecorModalProps {
  isOpen: boolean;
  folder?: StudioFolder | null;
  onClose: () => void;
  onSave: (folder: StudioFolder) => void;
}

const PASTEL_TINTS = [
  { name: 'Baby Pink', hex: '#FFD6E5', text: '#59293C' },
  { name: 'Lavender', hex: '#E8DCFF', text: '#3E2E61' },
  { name: 'Mint', hex: '#D4F4E2', text: '#1E4E36' },
  { name: 'Peach', hex: '#FFE4D4', text: '#5C3720' },
  { name: 'Sky', hex: '#DCEEFE', text: '#1F3C5E' },
  { name: 'Buttercup', hex: '#FFF2CC', text: '#57481C' },
  { name: 'Strawberry', hex: '#FFCCD5', text: '#5C1D29' },
  { name: 'Mocha', hex: '#EAE0D5', text: '#433428' },
];

const STICKERS = ['🌸', '✨', '🍓', '🎀', '🎨', '🧸', '☕', '🌙', '🐱', '💖', '⭐', '🌿'];

export const FolderDecorModal: React.FC<FolderDecorModalProps> = ({
  isOpen,
  folder,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [tint, setTint] = useState('#FFD6E5');
  const [sticker, setSticker] = useState('🌸');
  const [coverImage, setCoverImage] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (folder) {
      setName(folder.name);
      setTint(folder.tint);
      setSticker(folder.sticker);
      setCoverImage(folder.coverImage);
    } else {
      setName('');
      setTint('#FFD6E5');
      setSticker('🌸');
      setCoverImage(undefined);
    }
  }, [folder, isOpen]);

  if (!isOpen) return null;

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCoverImage(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim() || 'My Folder';
    const now = Date.now();
    const saved: StudioFolder = {
      id: folder?.id || `folder-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed,
      tint,
      sticker,
      coverImage,
      createdAt: folder?.createdAt || now,
      updatedAt: now,
    };
    onSave(saved);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
      <div
        className="w-full max-w-md rounded-3xl p-6 shadow-2xl border transition-all animate-in fade-in zoom-in-95"
        style={{
          background: 'var(--bg-canvas, #FFF5F8)',
          borderColor: 'var(--border-subtle, #F5D3DE)',
          color: 'var(--text-main, #3D2530)',
        }}
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center"
              style={{ background: 'var(--accent-soft, #FFE8F0)', color: 'var(--accent, #E57399)' }}
            >
              <FolderHeart size={18} />
            </div>
            <div>
              <h2 className="text-sm font-bold tracking-tight">
                {folder ? 'Decorate Folder' : 'New Studio Folder'}
              </h2>
              <p className="text-[11px] opacity-65">Customize tint, cute sticker & cover art</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full flex items-center justify-center transition-colors hover:bg-black/5"
          >
            <X size={15} />
          </button>
        </div>

        {/* Live Folder Preview Card */}
        <div className="mb-5">
          <label className="text-[11px] font-semibold block mb-1.5 opacity-80">Folder Preview</label>
          <div
            className="rounded-2xl p-3 border transition-all shadow-xs relative overflow-hidden"
            style={{
              backgroundColor: tint,
              borderColor: 'rgba(0,0,0,0.08)',
            }}
          >
            <div
              className="h-24 rounded-xl flex items-center justify-center relative overflow-hidden mb-2"
              style={{
                background: coverImage
                  ? `url(${coverImage}) center / cover no-repeat`
                  : 'linear-gradient(135deg, rgba(255,255,255,0.4) 0%, rgba(0,0,0,0.06) 100%)',
              }}
            >
              <span className="text-3xl drop-shadow-sm select-none">{sticker}</span>
            </div>
            <div className="px-1 flex items-center justify-between">
              <span className="text-xs font-bold truncate text-[#3D2530]">
                {name.trim() || 'Untitled Folder'}
              </span>
              <span className="text-[10px] opacity-70 text-[#3D2530]">0 boards</span>
            </div>
          </div>
        </div>

        <form onSubmit={handleFormSubmit} className="space-y-4">
          {/* Folder Name */}
          <div>
            <label className="text-[11px] font-semibold block mb-1 opacity-80">Folder Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Trigun Studies, OC Concepts, Anatomy"
              className="w-full px-3 py-2 rounded-xl text-xs border outline-none transition-all focus:ring-2 focus:ring-[#E57399]/30"
              style={{
                background: 'var(--bg-surface, #FFFFFF)',
                borderColor: 'var(--border-subtle, #F5D3DE)',
              }}
              autoFocus
            />
          </div>

          {/* Pastel Tint Choices */}
          <div>
            <label className="text-[11px] font-semibold block mb-1.5 opacity-80">Pastel Tint</label>
            <div className="grid grid-cols-4 gap-2">
              {PASTEL_TINTS.map((t) => (
                <button
                  key={t.hex}
                  type="button"
                  onClick={() => setTint(t.hex)}
                  className={`py-1.5 px-2 rounded-xl text-[10px] font-semibold border flex items-center justify-center transition-all ${
                    tint === t.hex ? 'ring-2 ring-offset-1 ring-[#E57399] shadow-xs' : 'opacity-85'
                  }`}
                  style={{
                    backgroundColor: t.hex,
                    color: t.text,
                    borderColor: 'rgba(0,0,0,0.08)',
                  }}
                >
                  {t.name}
                </button>
              ))}
            </div>
          </div>

          {/* Sticker Emoji Choices */}
          <div>
            <label className="text-[11px] font-semibold block mb-1.5 opacity-80">Folder Badge Sticker</label>
            <div className="flex flex-wrap gap-1.5">
              {STICKERS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSticker(s)}
                  className={`w-8 h-8 rounded-xl flex items-center justify-center text-sm border transition-all ${
                    sticker === s
                      ? 'bg-white shadow-xs border-[#E57399] scale-110'
                      : 'bg-white/60 border-transparent hover:bg-white'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          {/* Optional Custom Cover Art Upload */}
          <div>
            <label className="text-[11px] font-semibold block mb-1 opacity-80">Cover Illustration (Optional)</label>
            <div className="flex items-center gap-2">
              <label
                className="px-3 py-1.5 rounded-xl text-xs border cursor-pointer flex items-center gap-1.5 hover:bg-black/5 transition-colors"
                style={{
                  background: 'var(--bg-surface, #FFFFFF)',
                  borderColor: 'var(--border-subtle, #F5D3DE)',
                }}
              >
                <ImageIcon size={13} style={{ color: 'var(--accent, #E57399)' }} />
                <span>{coverImage ? 'Change Image...' : 'Upload Image...'}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>
              {coverImage && (
                <button
                  type="button"
                  onClick={() => setCoverImage(undefined)}
                  className="text-[11px] text-red-500 hover:underline"
                >
                  Remove Cover
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-black/5">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-xl text-xs font-medium hover:bg-black/5 transition-colors opacity-80"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-xl text-xs font-semibold text-white shadow-sm hover:opacity-90 flex items-center gap-1.5"
              style={{ background: 'var(--accent, #E57399)' }}
            >
              <Sparkles size={13} />
              <span>{folder ? 'Save Decor' : 'Create Folder'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
