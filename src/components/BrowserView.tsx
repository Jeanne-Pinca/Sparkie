import React, { useEffect, useState } from 'react';
import {
  ExternalLink,
  Globe,
  Moon,
  PanelRightClose,
  Pin,
  RotateCw,
  Search,
  Sparkles,
  Tv,
  Zap,
} from 'lucide-react';
import {
  hideInAppBrowser,
  isTauriRuntime,
  openInDefaultBrowser,
} from '../utils/desktop';
import { useCanvasStore } from '../store/useCanvasStore';

const QUICK_DESTINATIONS = [
  { label: 'Pinterest', url: 'https://www.pinterest.com', color: '#E60023', icon: '📌', desc: 'Your saved pins & boards' },
  { label: 'YouTube', url: 'https://www.youtube.com', color: '#FF0000', icon: '🎬', desc: 'Music & tutorials (AdBlock & account)' },
  { label: 'Google Images', url: 'https://images.google.com', color: '#4285F4', icon: '🔍', desc: 'Visual references' },
  { label: 'ArtStation', url: 'https://www.artstation.com', color: '#13AFF0', icon: '🎨', desc: 'Concept art studies' },
];

interface BrowserViewProps {
  isSplitPane?: boolean;
}

export const BrowserView: React.FC<BrowserViewProps> = ({ isSplitPane = false }) => {
  const showToast = useCanvasStore((s) => s.showToast);
  const isBrowserHibernated = useCanvasStore((s) => s.browserIsHibernated);
  const setBrowserIsHibernated = useCanvasStore((s) => s.setBrowserIsHibernated);
  const toggleBrowserSplit = useCanvasStore((s) => s.toggleBrowserSplit);

  const [inputUrl, setInputUrl] = useState('https://posemy.art');
  const [embedUrl, setEmbedUrl] = useState('https://posemy.art');
  const [activeTool, setActiveTool] = useState<'hub' | 'poser'>('hub');
  const [reloadKey, setReloadKey] = useState(0);

  // Immediately close any lingering native overlay window so canvas is 100% responsive
  useEffect(() => {
    if (isTauriRuntime()) {
      void hideInAppBrowser();
    }
  }, []);

  const handleOpenExternal = async (url: string) => {
    try {
      await openInDefaultBrowser(url);
      showToast('Opened in your default browser (Brave / Chrome)!');
    } catch {
      showToast('Could not launch browser');
    }
  };

  const handleSearchOrNavigate = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    if (trimmed.includes('posemy.art')) {
      setEmbedUrl('https://posemy.art');
      setActiveTool('poser');
      return;
    }
    const target = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : trimmed.includes('.')
      ? `https://${trimmed}`
      : `https://www.google.com/search?q=${encodeURIComponent(trimmed)}`;

    void handleOpenExternal(target);
  };

  return (
    <div
      className="flex-1 w-full h-full flex flex-col overflow-hidden select-none"
      style={{ background: 'var(--bg-canvas)' }}
    >
      {/* Top Navigation Bar */}
      <div
        className="px-3 py-2 border-b flex flex-wrap items-center gap-1.5 shrink-0"
        style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSearchOrNavigate(inputUrl);
          }}
          className="flex-1 min-w-[200px] flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border shadow-2xs"
          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <Search size={13} style={{ color: 'var(--text-muted)' }} />
          <input
            type="text"
            value={inputUrl}
            onChange={(e) => setInputUrl(e.target.value)}
            placeholder="Search Pinterest, YouTube, Google Images..."
            className="flex-1 bg-transparent text-xs outline-none font-medium"
            style={{ color: 'var(--text-main)' }}
          />
          <button
            type="submit"
            className="px-2 py-0.5 rounded text-[11px] font-bold text-white transition-opacity hover:opacity-90"
            style={{ background: 'var(--accent)' }}
            title="Search with your browser session"
          >
            Search
          </button>
        </form>

        {/* 1-Click Launchers using User's Real Browser Login Session */}
        <button
          type="button"
          onClick={() => void handleOpenExternal('https://www.youtube.com')}
          className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white flex items-center gap-1 shadow-2xs hover:opacity-90 transition-all shrink-0 active:scale-95"
          style={{ background: '#FF0000' }}
          title="Open YouTube in your browser (Already logged in with AdBlock)"
        >
          <Tv size={12} />
          <span>YouTube</span>
        </button>

        <button
          type="button"
          onClick={() => void handleOpenExternal('https://www.pinterest.com')}
          className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white flex items-center gap-1 shadow-2xs hover:opacity-90 transition-all shrink-0 active:scale-95"
          style={{ background: '#E60023' }}
          title="Open Pinterest in your browser (Already logged in with your boards)"
        >
          <span>📌 Pinterest</span>
        </button>

        {/* 3D Poser Toggle */}
        <button
          type="button"
          onClick={() => {
            setActiveTool(activeTool === 'poser' ? 'hub' : 'poser');
            setEmbedUrl('https://posemy.art');
          }}
          className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border flex items-center gap-1 shadow-2xs hover:opacity-90 transition-all shrink-0 active:scale-95 ${
            activeTool === 'poser' ? 'shadow-xs' : ''
          }`}
          style={{
            background: activeTool === 'poser' ? 'var(--accent-soft)' : 'var(--bg-surface)',
            borderColor: activeTool === 'poser' ? 'var(--accent)' : 'var(--border-subtle)',
            color: activeTool === 'poser' ? 'var(--accent)' : 'var(--text-main)',
          }}
          title="Toggle In-App 3D Mannequin Poser"
        >
          <span>💃 3D Poser</span>
        </button>

        {/* Close Split Screen */}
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
            <PanelRightClose size={13} />
          </button>
        )}
      </div>

      {/* Main View Area */}
      {isBrowserHibernated ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center select-none">
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center mb-3 shadow-xs"
            style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            <Moon size={24} />
          </div>
          <h3 className="text-sm font-bold tracking-tight mb-1" style={{ color: 'var(--text-main)' }}>
            Reference Panel is Sleeping
          </h3>
          <p className="text-xs max-w-xs mb-4 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            0 MB RAM used. Click Wake to resume.
          </p>
          <button
            type="button"
            onClick={() => setBrowserIsHibernated(false)}
            className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white flex items-center gap-1.5 shadow-xs hover:opacity-90 active:scale-95"
            style={{ background: 'var(--accent)' }}
          >
            <Zap size={13} />
            <span>Wake Up</span>
          </button>
        </div>
      ) : activeTool === 'poser' ? (
        /* In-App 3D Mannequin Poser (Runs cleanly inside the split pane) */
        <div className="flex-1 flex flex-col bg-white overflow-hidden relative">
          <div
            className="px-3 py-1 border-b flex items-center justify-between text-xs shrink-0"
            style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
          >
            <span className="font-semibold text-muted text-[11px] flex items-center gap-1">
              <Globe size={11} style={{ color: 'var(--accent)' }} />
              <span>PoseMyArt 3D Poser (Drag model to pose, screenshot to canvas)</span>
            </span>
            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              className="p-1 rounded hover:opacity-75"
              style={{ color: 'var(--text-muted)' }}
              title="Reload Poser"
            >
              <RotateCw size={11} />
            </button>
          </div>
          <iframe
            key={reloadKey}
            src={embedUrl}
            title="3D Poser"
            className="w-full flex-1 border-0"
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
          />
        </div>
      ) : (
        /* Reference & Media Hub */
        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3 select-none">
          {/* Quick Launch Cards */}
          <div className="grid grid-cols-2 gap-2">
            {QUICK_DESTINATIONS.map((dest) => (
              <button
                key={dest.label}
                type="button"
                onClick={() => void handleOpenExternal(dest.url)}
                className="p-3 rounded-xl border flex flex-col items-start gap-1 text-left transition-all hover:-translate-y-0.5 hover:shadow-sm active:scale-98 group"
                style={{
                  background: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between w-full">
                  <span className="text-base">{dest.icon}</span>
                  <ExternalLink size={11} className="opacity-40 group-hover:opacity-100 transition-opacity" />
                </div>
                <span className="text-xs font-bold" style={{ color: 'var(--text-main)' }}>
                  {dest.label}
                </span>
                <span className="text-[10px] leading-tight" style={{ color: 'var(--text-muted)' }}>
                  {dest.desc}
                </span>
              </button>
            ))}
          </div>

          {/* PureRef-Style Split Workflow Card */}
          <div
            className="p-3.5 rounded-2xl border flex flex-col gap-2"
            style={{
              background: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="flex items-center gap-1.5 font-bold text-xs" style={{ color: 'var(--accent)' }}>
              <Pin size={13} />
              <span>PureRef-Style Workflow (Best for Artists)</span>
            </div>
            <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-main)' }}>
              Because Chrome and Brave encrypt your cookies for security, third-party apps cannot copy your passwords or logins.
            </p>
            <div
              className="p-2.5 rounded-xl border text-[11px] leading-relaxed flex flex-col gap-1.5"
              style={{
                background: 'var(--bg-canvas)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div className="flex items-center gap-1.5 font-semibold text-accent">
                <Sparkles size={12} />
                <span>How to use your real logged-in sessions:</span>
              </div>
              <ol className="list-decimal list-inside space-y-1 text-muted text-[10.5px]">
                <li>
                  Click <strong>Pin On Top</strong> (or press <kbd className="px-1 rounded bg-black/5 font-mono">Ctrl+Shift+A</kbd>) in Sparkie's top bar.
                </li>
                <li>
                  Open your browser (Brave / Chrome) with <strong>Pinterest</strong> or <strong>YouTube</strong>.
                </li>
                <li>
                  Snap your browser to the right side of your screen: you have your <strong>real saved Pinterest boards</strong> and <strong>ad-free YouTube</strong>!
                </li>
                <li>
                  <strong>Drag any pin or image directly from your browser</strong> across into Sparkie's infinite canvas!
                </li>
              </ol>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
