import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ExternalLink,
  Globe,
  Moon,
  PanelRightClose,
  RotateCw,
  Search,
  Sparkles,
  Tv,
  Zap,
} from 'lucide-react';
import {
  hideInAppBrowser,
  isTauriRuntime,
  navigateInAppBrowser,
  openInAppBrowser,
  openInDefaultBrowser,
  setInAppBrowserBounds,
} from '../utils/desktop';
import { useCanvasStore } from '../store/useCanvasStore';

const QUICK_DESTINATIONS = [
  { label: 'Pinterest', url: 'https://www.pinterest.com', icon: '📌', color: '#E60023' },
  { label: 'YouTube', url: 'https://www.youtube.com', icon: '🎬', color: '#FF0000' },
  { label: 'Google Images', url: 'https://images.google.com', icon: '🔍', color: '#4285F4' },
  { label: 'Sign in Google', url: 'https://accounts.google.com', icon: '🔑', color: '#4285F4' },
  { label: 'ArtStation', url: 'https://www.artstation.com', icon: '🎨', color: '#13AFF0' },
  { label: 'PoseMyArt 3D', url: 'https://posemy.art', icon: '💃', color: '#E57399' },
];

interface BrowserViewProps {
  isSplitPane?: boolean;
}

export const BrowserView: React.FC<BrowserViewProps> = ({ isSplitPane = false }) => {
  const showToast = useCanvasStore((s) => s.showToast);
  const isBrowserHibernated = useCanvasStore((s) => s.browserIsHibernated);
  const setBrowserIsHibernated = useCanvasStore((s) => s.setBrowserIsHibernated);
  const toggleBrowserSplit = useCanvasStore((s) => s.toggleBrowserSplit);

  const [inputUrl, setInputUrl] = useState('https://www.pinterest.com');
  const [currentUrl, setCurrentUrl] = useState('https://www.pinterest.com');
  const isBrowserRunningRef = useRef(false);
  const currentUrlRef = useRef(currentUrl);
  currentUrlRef.current = currentUrl;

  const containerRef = useRef<HTMLDivElement>(null);
  const inTauri = isTauriRuntime();

  const normalizeUrl = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return 'https://www.pinterest.com';
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    if (trimmed.includes('.') && !trimmed.includes(' ')) return `https://${trimmed}`;
    return `https://www.google.com/search?q=${encodeURIComponent(trimmed)}`;
  };

  // Calculates exact client coordinates to anchor directly inside Sparkie's split pane
  const updateNativeBounds = useCallback(async (isInitialLaunch = false, targetUrl?: string) => {
    if (!inTauri) return;
    if (!containerRef.current || isBrowserHibernated) {
      await hideInAppBrowser();
      return;
    }

    const rect = containerRef.current.getBoundingClientRect();
    if (rect.width <= 30 || rect.height <= 30) {
      await hideInAppBrowser();
      return;
    }

    try {
      const logicalX = Math.round(rect.left);
      const logicalY = Math.round(rect.top);
      const logicalWidth = Math.round(rect.width);
      const logicalHeight = Math.round(rect.height);

      if (isInitialLaunch || !isBrowserRunningRef.current) {
        isBrowserRunningRef.current = true;
        await openInAppBrowser(
          targetUrl ?? currentUrlRef.current,
          logicalX,
          logicalY,
          logicalWidth,
          logicalHeight
        );
      } else {
        await setInAppBrowserBounds(logicalX, logicalY, logicalWidth, logicalHeight, true);
      }
    } catch {
      // Ignored if window is destroyed or resizing mid-frame
    }
  }, [inTauri, isBrowserHibernated]);

  // Initial mount: launch native in-app browser once (and hide ONLY on real unmount!)
  useEffect(() => {
    if (inTauri && !isBrowserHibernated) {
      const timer = setTimeout(() => {
        void updateNativeBounds(true);
      }, 120);
      return () => clearTimeout(timer);
    }
  }, [inTauri, isBrowserHibernated, updateNativeBounds]);

  // Hide native child browser ONLY when BrowserView actually unmounts
  useEffect(() => {
    return () => {
      if (inTauri) {
        isBrowserRunningRef.current = false;
        void hideInAppBrowser();
      }
    };
  }, [inTauri]);

  // Synchronize on window resize OR container resize (split drag / auto-hiding topbar)
  useEffect(() => {
    const onResize = () => {
      void updateNativeBounds(false);
    };

    window.addEventListener('resize', onResize);
    let ro: ResizeObserver | null = null;
    if (containerRef.current && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => {
        if (isBrowserRunningRef.current) {
          void updateNativeBounds(false);
        }
      });
      ro.observe(containerRef.current);
    }

    return () => {
      window.removeEventListener('resize', onResize);
      if (ro) ro.disconnect();
    };
  }, [updateNativeBounds]);

  const handleNavigate = async (raw: string) => {
    const next = normalizeUrl(raw);
    setInputUrl(next);
    setCurrentUrl(next);
    currentUrlRef.current = next;

    if (isBrowserHibernated) {
      setBrowserIsHibernated(false);
    }

    if (inTauri) {
      if (!isBrowserRunningRef.current) {
        await updateNativeBounds(true, next);
      } else {
        await navigateInAppBrowser(next);
      }
    }
  };

  const handleOpenExternal = async (url?: string) => {
    const target = normalizeUrl(url ?? inputUrl);
    try {
      await openInDefaultBrowser(target);
      showToast('Opened in your default browser (Brave / Chrome)!');
    } catch {
      showToast('Could not launch external browser');
    }
  };

  return (
    <div
      className="flex-1 w-full h-full flex flex-col overflow-hidden select-none"
      style={{ background: 'var(--bg-canvas)' }}
    >
      {/* Top Address & Navigation Bar */}
      <div
        className="px-3 py-2 border-b flex flex-wrap items-center gap-1.5 shrink-0 z-30"
        style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleNavigate(inputUrl);
          }}
          className="flex-1 min-w-[200px] flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border shadow-2xs"
          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <Search size={13} style={{ color: 'var(--text-muted)' }} />
          <input
            type="text"
            value={inputUrl}
            onChange={(e) => setInputUrl(e.target.value)}
            placeholder="Search YouTube, Pinterest, Google..."
            className="flex-1 bg-transparent text-xs outline-none font-medium"
            style={{ color: 'var(--text-main)' }}
          />
          <button
            type="submit"
            className="px-2 py-0.5 rounded text-[11px] font-bold text-white transition-opacity hover:opacity-90"
            style={{ background: 'var(--accent)' }}
          >
            Go
          </button>
          <button
            type="button"
            onClick={() => void handleNavigate(inputUrl)}
            className="p-1 rounded-md hover:opacity-75 transition-opacity"
            style={{ color: 'var(--text-muted)' }}
            title="Reload"
          >
            <RotateCw size={11} />
          </button>
        </form>

        {/* 1-Click YouTube and Pinterest Quick Buttons */}
        <button
          type="button"
          onClick={() => void handleNavigate('https://www.youtube.com')}
          className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white flex items-center gap-1 shadow-2xs hover:opacity-90 transition-all shrink-0 active:scale-95"
          style={{ background: '#FF0000' }}
          title="Watch YouTube videos or music while drawing"
        >
          <Tv size={12} />
          <span>YouTube</span>
        </button>

        <button
          type="button"
          onClick={() => void handleNavigate('https://www.pinterest.com')}
          className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white flex items-center gap-1 shadow-2xs hover:opacity-90 transition-all shrink-0 active:scale-95"
          style={{ background: '#E60023' }}
          title="Browse Pinterest boards and pins"
        >
          <span>📌 Pinterest</span>
        </button>

        {/* Sleep Tab RAM Saver Toggle */}
        <button
          type="button"
          onClick={() => {
            const next = !isBrowserHibernated;
            setBrowserIsHibernated(next);
            if (next && inTauri) {
              void hideInAppBrowser();
              isBrowserRunningRef.current = false;
            } else {
              void updateNativeBounds(true);
            }
            showToast(next ? 'Browser put to sleep (0 MB RAM)' : 'Browser woken up!');
          }}
          className={`px-2 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1 transition-all hover:opacity-90 shrink-0 ${
            isBrowserHibernated ? 'shadow-2xs font-semibold' : ''
          }`}
          style={{
            background: isBrowserHibernated ? 'var(--accent-soft)' : 'var(--bg-surface)',
            borderColor: isBrowserHibernated ? 'var(--accent)' : 'var(--border-subtle)',
            color: isBrowserHibernated ? 'var(--accent)' : 'var(--text-main)',
          }}
          title={
            isBrowserHibernated
              ? 'Browser is Sleeping (0 MB RAM). Click to wake up!'
              : 'Sleep browser to release RAM & GPU'
          }
        >
          {isBrowserHibernated ? <Zap size={12} /> : <Moon size={12} />}
          <span className="hidden sm:inline">{isBrowserHibernated ? 'Wake' : 'Sleep'}</span>
        </button>

        <button
          type="button"
          onClick={() => void handleOpenExternal()}
          className="p-1.5 rounded-lg border flex items-center justify-center hover:opacity-85 shrink-0"
          style={{
            background: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-muted)',
          }}
          title="Open in your default external browser"
        >
          <ExternalLink size={13} />
        </button>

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

      {/* Quick Destination Strip */}
      <div
        className="px-3 py-1.5 border-b flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0 text-xs"
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <span className="text-[11px] font-semibold text-muted shrink-0 flex items-center gap-1 mr-1">
          <Globe size={11} style={{ color: 'var(--accent)' }} />
          <span>Quick:</span>
        </span>

        {QUICK_DESTINATIONS.map((dest) => (
          <button
            key={dest.label}
            type="button"
            onClick={() => void handleNavigate(dest.url)}
            className="px-2 py-0.5 rounded text-[11px] font-medium border hover:opacity-85 shrink-0 flex items-center gap-1 transition-all"
            style={{
              background: currentUrl === dest.url ? 'var(--accent-soft)' : 'var(--bg-canvas)',
              borderColor: currentUrl === dest.url ? 'var(--accent)' : 'var(--border-subtle)',
              color: currentUrl === dest.url ? 'var(--accent)' : 'var(--text-main)',
            }}
          >
            <span>{dest.icon}</span>
            <span>{dest.label}</span>
          </button>
        ))}

        <div className="ml-auto text-[10px] text-muted shrink-0 flex items-center gap-1 font-medium hidden md:flex">
          <Sparkles size={11} style={{ color: 'var(--accent)' }} />
          <span>Native In-App Chromium</span>
        </div>
      </div>

      {/* Main Content Area Container: The native WebView renders exactly on top of this container */}
      {isBrowserHibernated ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center select-none">
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center mb-3 shadow-xs"
            style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            <Moon size={24} />
          </div>
          <h3 className="text-sm font-bold tracking-tight mb-1" style={{ color: 'var(--text-main)' }}>
            Browser is Sleeping
          </h3>
          <p className="text-xs max-w-xs mb-4 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            Video playback and web memory have been paused (0 MB RAM). 100% of your system is dedicated to sketching.
          </p>
          <button
            type="button"
            onClick={() => {
              setBrowserIsHibernated(false);
              void updateNativeBounds(true);
            }}
            className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white flex items-center gap-1.5 shadow-xs hover:opacity-90 active:scale-95"
            style={{ background: 'var(--accent)' }}
          >
            <Zap size={13} />
            <span>Wake Up & Resume</span>
          </button>
        </div>
      ) : (
        <div ref={containerRef} className="flex-1 relative w-full h-full bg-white overflow-hidden">
          {!inTauri && (
            <iframe
              src={currentUrl}
              title="Reference Browser"
              className="w-full h-full border-0"
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
            />
          )}
        </div>
      )}
    </div>
  );
};
