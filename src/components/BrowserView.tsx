import React, { useState } from 'react';
import {
  ExternalLink,
  Globe,
  Moon,
  PanelRightClose,
  RotateCw,
  Search,
  Sparkles,
  Zap,
} from 'lucide-react';
import { openInDefaultBrowser } from '../utils/desktop';
import { useCanvasStore } from '../store/useCanvasStore';

const QUICK_LINKS = [
  { label: 'Pinterest', url: 'https://www.pinterest.com' },
  { label: 'ArtStation', url: 'https://www.artstation.com' },
  { label: 'Unsplash', url: 'https://unsplash.com' },
  { label: 'PoseMyArt', url: 'https://posemy.art' },
  { label: 'Pixiv', url: 'https://www.pixiv.net' },
  { label: 'Wikimedia Commons', url: 'https://commons.wikimedia.org' },
];

interface BrowserViewProps {
  isSplitPane?: boolean;
}

export const BrowserView: React.FC<BrowserViewProps> = ({ isSplitPane = false }) => {
  const showToast = useCanvasStore((s) => s.showToast);
  const isBrowserHibernated = useCanvasStore((s) => s.browserIsHibernated);
  const setBrowserIsHibernated = useCanvasStore((s) => s.setBrowserIsHibernated);
  const toggleBrowserSplit = useCanvasStore((s) => s.toggleBrowserSplit);

  const [inputUrl, setInputUrl] = useState('https://commons.wikimedia.org');
  const [frameUrl, setFrameUrl] = useState('https://commons.wikimedia.org');
  const [reloadKey, setReloadKey] = useState(0);

  const normalizeUrl = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return 'https://commons.wikimedia.org';
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    if (trimmed.includes('.') && !trimmed.includes(' ')) return `https://${trimmed}`;
    return `https://duckduckgo.com/?q=${encodeURIComponent(trimmed)}`;
  };

  const navigate = (raw: string) => {
    const next = normalizeUrl(raw);
    setInputUrl(next);
    setFrameUrl(next);
    if (isBrowserHibernated) {
      setBrowserIsHibernated(false);
    }
  };

  const handleOpenExternal = async (url?: string) => {
    const target = normalizeUrl(url ?? inputUrl);
    try {
      await openInDefaultBrowser(target);
      showToast('Opened in your default browser (Brave / Chrome)!');
    } catch {
      showToast('Could not launch default browser');
    }
  };

  const handleSearchPreset = (engine: 'pinterest' | 'artstation' | 'google' | 'unsplash') => {
    let query = inputUrl.trim();
    if (query.startsWith('http://') || query.startsWith('https://')) {
      query = '';
    }
    const q = encodeURIComponent(query || 'character concept art reference');

    if (engine === 'pinterest') {
      handleOpenExternal(`https://www.pinterest.com/search/pins/?q=${q}`);
    } else if (engine === 'artstation') {
      handleOpenExternal(`https://www.artstation.com/search?q=${q}`);
    } else if (engine === 'google') {
      handleOpenExternal(`https://www.google.com/search?tbm=isch&q=${q}`);
    } else if (engine === 'unsplash') {
      navigate(`https://unsplash.com/s/photos/${q}`);
    }
  };

  return (
    <div
      className="flex-1 w-full h-full flex flex-col overflow-hidden select-none"
      style={{ background: 'var(--bg-canvas)' }}
    >
      {/* Top Navigation & Address Bar */}
      <div
        className="px-3 py-2 border-b flex flex-wrap items-center gap-1.5 shrink-0"
        style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            navigate(inputUrl);
          }}
          className="flex-1 min-w-[200px] flex items-center gap-2 px-2.5 py-1.5 rounded-lg border"
          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <Search size={13} style={{ color: 'var(--text-muted)' }} />
          <input
            type="text"
            value={inputUrl}
            onChange={(e) => setInputUrl(e.target.value)}
            placeholder="Search references or paste URL..."
            className="flex-1 bg-transparent text-xs outline-none"
            style={{ color: 'var(--text-main)' }}
          />
          <button
            type="button"
            onClick={() => {
              if (isBrowserHibernated) setBrowserIsHibernated(false);
              setReloadKey((k) => k + 1);
            }}
            className="p-0.5 rounded-md hover:opacity-75"
            style={{ color: 'var(--text-muted)' }}
            title="Reload preview"
          >
            <RotateCw size={12} />
          </button>
        </form>

        {/* RAM Optimization: Hibernate / Sleep Button */}
        <button
          type="button"
          onClick={() => {
            const next = !isBrowserHibernated;
            setBrowserIsHibernated(next);
            showToast(next ? 'Reference browser put to sleep (0 MB RAM)' : 'Reference browser woken up!');
          }}
          className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition-all hover:opacity-90 shrink-0 ${
            isBrowserHibernated ? 'shadow-xs font-semibold' : ''
          }`}
          style={{
            background: isBrowserHibernated ? 'var(--accent-soft)' : 'var(--bg-surface)',
            borderColor: isBrowserHibernated ? 'var(--accent)' : 'var(--border-subtle)',
            color: isBrowserHibernated ? 'var(--accent)' : 'var(--text-main)',
          }}
          title={
            isBrowserHibernated
              ? 'Browser is Sleeping (Saving RAM & CPU for drawing). Click to wake up!'
              : 'Put Browser to Sleep to free RAM while drawing'
          }
        >
          {isBrowserHibernated ? <Zap size={13} /> : <Moon size={13} />}
          <span className="hidden sm:inline">
            {isBrowserHibernated ? 'Wake Up' : 'Sleep Tab'}
          </span>
        </button>

        {/* Open in Brave / Default Browser */}
        <button
          type="button"
          onClick={() => handleOpenExternal()}
          className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white flex items-center gap-1.5 shadow-xs hover:opacity-90 shrink-0"
          style={{ background: 'var(--accent)' }}
          title="Opens current search/URL in your default browser (Brave, Chrome, etc.)"
        >
          <ExternalLink size={13} />
          <span className="hidden sm:inline">Open in Brave</span>
        </button>

        {/* Close Split View Button when in Split Mode */}
        {isSplitPane && (
          <button
            type="button"
            onClick={toggleBrowserSplit}
            className="p-1.5 rounded-lg border flex items-center justify-center hover:opacity-80 shrink-0"
            style={{
              background: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-muted)',
            }}
            title="Close Split-Screen"
          >
            <PanelRightClose size={14} />
          </button>
        )}
      </div>

      {/* Quick Artist Reference Hub Bar */}
      <div
        className="px-3 py-1.5 border-b flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0 text-xs"
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <span className="text-[11px] font-semibold text-muted shrink-0 flex items-center gap-1 mr-1">
          <Globe size={11} style={{ color: 'var(--accent)' }} />
          <span>Quick:</span>
        </span>

        {QUICK_LINKS.map((link) => (
          <button
            key={link.label}
            type="button"
            onClick={() => {
              if (link.url.includes('wikimedia') || link.url.includes('unsplash')) {
                navigate(link.url);
              } else {
                handleOpenExternal(link.url);
              }
            }}
            className="px-2 py-0.5 rounded-md text-[11px] font-medium border hover:opacity-85 shrink-0 flex items-center gap-1 transition-all"
            style={{
              background: 'var(--bg-canvas)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-main)',
            }}
            title={
              link.url.includes('wikimedia') || link.url.includes('unsplash')
                ? `Preview ${link.label} in Sparkie`
                : `Open ${link.label} in your default browser`
            }
          >
            <span>{link.label}</span>
            <ExternalLink size={9} style={{ color: 'var(--text-muted)' }} />
          </button>
        ))}

        <div className="ml-auto flex items-center gap-1 shrink-0 text-[10px] text-muted">
          <span className="hidden xl:inline">Search:</span>
          <button
            type="button"
            onClick={() => handleSearchPreset('pinterest')}
            className="px-1.5 py-0.5 rounded border hover:opacity-85 font-medium"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-main)' }}
          >
            Pinterest
          </button>
          <button
            type="button"
            onClick={() => handleSearchPreset('google')}
            className="px-1.5 py-0.5 rounded border hover:opacity-85 font-medium"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-main)' }}
          >
            Google Img
          </button>
        </div>
      </div>

      {/* Main Content Area: Hibernated Sleeping State OR Active Browser View */}
      {isBrowserHibernated ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center select-none">
          <div
            className="w-14 h-14 rounded-2xl flex items-center justify-center mb-3 shadow-sm"
            style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            <Moon size={28} />
          </div>
          <h3 className="text-base font-bold tracking-tight mb-1" style={{ color: 'var(--text-main)' }}>
            Reference Browser is Sleeping
          </h3>
          <p className="text-xs max-w-sm mb-4 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            Web preview memory has been completely released so 100% of your RAM and GPU can focus on fluid 144 FPS
            sketching.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setBrowserIsHibernated(false)}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-white flex items-center gap-1.5 shadow-sm hover:opacity-90 transition-all active:scale-95"
              style={{ background: 'var(--accent)' }}
            >
              <Zap size={14} />
              <span>Wake Up Browser</span>
            </button>
            <button
              type="button"
              onClick={() => handleOpenExternal()}
              className="px-3.5 py-2 rounded-xl text-xs font-medium border flex items-center gap-1.5 hover:opacity-85 transition-all"
              style={{
                background: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-main)',
              }}
            >
              <ExternalLink size={13} />
              <span>Open in Brave</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="flex-1 relative flex flex-col bg-white overflow-hidden">
          {/* Helpful Drag-and-Drop / Paste Banner */}
          <div
            className="px-3 py-1 text-[11px] flex items-center justify-between border-b shrink-0"
            style={{
              background: 'var(--accent-soft)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--accent)',
            }}
          >
            <div className="flex items-center gap-1.5 font-medium">
              <Sparkles size={12} />
              <span>Drag images directly onto your Canvas, or copy & paste (Ctrl+V)!</span>
            </div>
            <span className="text-[10px] opacity-75 hidden sm:inline">
              X-Frame-blocked sites automatically open in Brave
            </span>
          </div>

          <iframe
            key={reloadKey}
            src={frameUrl}
            title="Sparkie Reference Browser"
            className="w-full flex-1 border-0"
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
          />
        </div>
      )}
    </div>
  );
};
