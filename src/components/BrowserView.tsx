import React, { useState } from 'react';
import { ExternalLink, Globe, RotateCw, Search } from 'lucide-react';
import { openInDefaultBrowser } from '../utils/desktop';
import { useCanvasStore } from '../store/useCanvasStore';

const QUICK_LINKS = [
  { label: 'Pinterest', url: 'https://www.pinterest.com' },
  { label: 'Unsplash', url: 'https://unsplash.com' },
  { label: 'ArtStation', url: 'https://www.artstation.com' },
  { label: 'Pixiv', url: 'https://www.pixiv.net' },
  { label: 'PoseMyArt', url: 'https://posemy.art' },
  { label: 'Wikimedia Refs', url: 'https://commons.wikimedia.org' },
];

export const BrowserView: React.FC = () => {
  const showToast = useCanvasStore((s) => s.showToast);
  const [inputUrl, setInputUrl] = useState('https://commons.wikimedia.org');
  const [frameUrl, setFrameUrl] = useState('https://commons.wikimedia.org');
  const [reloadKey, setReloadKey] = useState(0);

  const normalizeUrl = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return 'https://unsplash.com';
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    if (trimmed.includes('.') && !trimmed.includes(' ')) return `https://${trimmed}`;
    return `https://duckduckgo.com/?q=${encodeURIComponent(trimmed)}`;
  };

  const navigate = (raw: string) => {
    const next = normalizeUrl(raw);
    setInputUrl(next);
    setFrameUrl(next);
  };

  const handleOpenExternal = async (url?: string) => {
    const target = normalizeUrl(url ?? inputUrl);
    try {
      await openInDefaultBrowser(target);
      showToast('Opened in your default browser!');
    } catch {
      showToast('Could not launch default browser');
    }
  };

  return (
    <div className="flex-1 w-full h-full flex flex-col overflow-hidden" style={{ background: 'var(--bg-canvas)' }}>
      {/* Address & Quick Links Bar */}
      <div
        className="px-4 py-2.5 border-b flex flex-wrap items-center gap-2 shrink-0"
        style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            navigate(inputUrl);
          }}
          className="flex-1 min-w-[240px] flex items-center gap-2 px-3 py-1.5 rounded-xl border"
          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <Search size={13} style={{ color: 'var(--text-muted)' }} />
          <input
            type="text"
            value={inputUrl}
            onChange={(e) => setInputUrl(e.target.value)}
            placeholder="Enter URL or search references..."
            className="flex-1 bg-transparent text-xs outline-none"
            style={{ color: 'var(--text-main)' }}
          />
          <button
            type="button"
            onClick={() => setReloadKey((k) => k + 1)}
            className="p-1 rounded-md hover:opacity-75"
            style={{ color: 'var(--text-muted)' }}
            title="Reload preview"
          >
            <RotateCw size={12} />
          </button>
        </form>

        <button
          type="button"
          onClick={() => handleOpenExternal()}
          className="px-3 py-1.5 rounded-xl text-xs font-semibold text-white flex items-center gap-1.5 shadow-sm hover:opacity-90 shrink-0"
          style={{ background: 'var(--accent)' }}
          title="Opens in your OS default browser (e.g. Brave)"
        >
          <ExternalLink size={13} />
          <span>Open in Default Browser</span>
        </button>
      </div>

      {/* Quick Artist Reference Shortcuts */}
      <div
        className="px-4 py-1.5 border-b flex items-center gap-1.5 overflow-x-auto shrink-0"
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <Globe size={12} style={{ color: 'var(--text-muted)' }} className="shrink-0 mr-1" />
        {QUICK_LINKS.map((link) => (
          <button
            key={link.label}
            type="button"
            onClick={() => handleOpenExternal(link.url)}
            className="px-2.5 py-1 rounded-lg text-[11px] font-medium border hover:opacity-80 shrink-0 flex items-center gap-1"
            style={{
              background: 'var(--bg-canvas)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-main)',
            }}
            title={`Open ${link.label} in your default browser`}
          >
            <span>{link.label}</span>
            <ExternalLink size={10} style={{ color: 'var(--text-muted)' }} />
          </button>
        ))}
        <span className="ml-auto text-[10px] shrink-0 hidden lg:inline" style={{ color: 'var(--text-muted)' }}>
          Tip: Pin Sparkie On Top + drag or Ctrl+V images straight from Brave!
        </span>
      </div>

      {/* Embedded Web Preview */}
      <div className="flex-1 relative bg-white">
        <iframe
          key={reloadKey}
          src={frameUrl}
          title="Sparkie Reference Browser"
          className="w-full h-full border-0"
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
        />
      </div>
    </div>
  );
};
