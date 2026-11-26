import React, { useCallback, useEffect, useState } from 'react';
import {
  ExternalLink,
  Globe,
  Image as ImageIcon,
  Loader2,
  Moon,
  PanelRightClose,
  Plus,
  RotateCw,
  Search,
  Sparkles,
  Zap,
} from 'lucide-react';
import { openInDefaultBrowser } from '../utils/desktop';
import { useCanvasStore } from '../store/useCanvasStore';

interface OpenverseImage {
  id: string;
  title: string;
  url: string;
  thumbnail: string;
  creator?: string;
  width?: number;
  height?: number;
  license?: string;
}

const ARTIST_PRESET_TAGS = [
  'Vash the Stampede',
  'Anime concept art',
  'Character design',
  'Dynamic poses',
  'Color palette inspiration',
  'Cyberpunk city',
  'Hand anatomy',
  'Mecha design',
];

interface BrowserViewProps {
  isSplitPane?: boolean;
}

export const BrowserView: React.FC<BrowserViewProps> = ({ isSplitPane = false }) => {
  const showToast = useCanvasStore((s) => s.showToast);
  const isBrowserHibernated = useCanvasStore((s) => s.browserIsHibernated);
  const setBrowserIsHibernated = useCanvasStore((s) => s.setBrowserIsHibernated);
  const toggleBrowserSplit = useCanvasStore((s) => s.toggleBrowserSplit);
  const addImage = useCanvasStore((s) => s.addImage);

  // Default to built-in reference grid mode instead of wikimedia
  const [activeMode, setActiveMode] = useState<'grid' | 'web'>('grid');
  const [query, setQuery] = useState('Vash the Stampede');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<OpenverseImage[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Web view state (for embeds)
  const [webUrl, setWebUrl] = useState('https://posemy.art');
  const [frameUrl, setFrameUrl] = useState('https://posemy.art');
  const [reloadKey, setReloadKey] = useState(0);

  // Search Openverse REST API (700M+ free high-res references with no X-Frame-Options issues)
  const fetchReferences = useCallback(async (searchQuery: string) => {
    const q = searchQuery.trim();
    if (!q) return;
    setLoading(true);
    setSearchError(null);

    try {
      const resp = await fetch(
        `https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&page_size=24`
      );
      if (!resp.ok) {
        throw new Error(`Search failed (${resp.status})`);
      }
      const data = await resp.json();
      const rawResults = (data.results || []) as OpenverseImage[];
      setResults(rawResults);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not fetch references';
      setSearchError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  // Initial reference fetch
  useEffect(() => {
    void fetchReferences('Vash the Stampede');
  }, [fetchReferences]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (activeMode !== 'grid') {
      setActiveMode('grid');
    }
    void fetchReferences(query);
  };

  const handleAddImageToCanvas = (img: OpenverseImage) => {
    const store = useCanvasStore.getState();
    const { x: vx, y: vy, zoom } = store.viewport;
    // Position centered in current canvas view
    const worldX = (-vx + 340) / zoom;
    const worldY = (-vy + 260) / zoom;

    const maxSide = 320;
    const aspect = img.height && img.width ? img.height / img.width : 1;
    const w = aspect >= 1 ? maxSide / aspect : maxSide;
    const h = aspect >= 1 ? maxSide : maxSide * aspect;

    addImage(img.url, img.title || 'Reference', Math.round(worldX - w / 2), Math.round(worldY - h / 2), Math.round(w), Math.round(h));
    showToast(`Added "${(img.title || 'Reference').slice(0, 22)}..." to canvas!`);
  };

  const handleOpenExternal = async (url: string) => {
    try {
      await openInDefaultBrowser(url);
      showToast('Opened in your default browser (Brave / Chrome)!');
    } catch {
      showToast('Could not launch external browser');
    }
  };

  const handleLaunchPinterest = () => {
    const q = query.trim() || 'character concept art reference';
    handleOpenExternal(`https://www.pinterest.com/search/pins/?q=${encodeURIComponent(q)}`);
  };

  const handleLaunchGoogleImages = () => {
    const q = query.trim() || 'character concept art reference';
    handleOpenExternal(`https://www.google.com/search?tbm=isch&q=${encodeURIComponent(q)}`);
  };

  const handleLaunchArtStation = () => {
    const q = query.trim() || 'concept art';
    handleOpenExternal(`https://www.artstation.com/search?q=${encodeURIComponent(q)}`);
  };

  const handleNavigateWeb = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    const target = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : trimmed.includes('.')
      ? `https://${trimmed}`
      : `https://www.google.com/search?q=${encodeURIComponent(trimmed)}`;

    // If user enters Pinterest or Google, open externally or warn gently about X-Frame-Options
    if (target.includes('pinterest.com') || target.includes('google.com')) {
      handleOpenExternal(target);
      return;
    }

    setWebUrl(target);
    setFrameUrl(target);
    setActiveMode('web');
  };

  return (
    <div
      className="flex-1 w-full h-full flex flex-col overflow-hidden select-none"
      style={{ background: 'var(--bg-canvas)' }}
    >
      {/* Top Search & Actions Bar */}
      <div
        className="px-3 py-2 border-b flex flex-wrap items-center gap-1.5 shrink-0"
        style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
      >
        <form
          onSubmit={handleSearchSubmit}
          className="flex-1 min-w-[190px] flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border shadow-2xs"
          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <Search size={13} style={{ color: 'var(--text-muted)' }} />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search references (e.g. Vash the Stampede, anime poses)..."
            className="flex-1 bg-transparent text-xs outline-none font-medium"
            style={{ color: 'var(--text-main)' }}
          />
          {loading && <Loader2 size={12} className="animate-spin text-accent" />}
          <button
            type="button"
            onClick={() => void fetchReferences(query)}
            className="p-1 rounded-md hover:opacity-75 transition-opacity"
            style={{ color: 'var(--text-muted)' }}
            title="Refresh search"
          >
            <RotateCw size={11} />
          </button>
        </form>

        {/* 1-Click Launchers for Pinterest & Google Images */}
        <button
          type="button"
          onClick={handleLaunchPinterest}
          className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white flex items-center gap-1.5 shadow-2xs hover:opacity-90 transition-all shrink-0 active:scale-95"
          style={{ background: '#E60023' }}
          title="Browse Pinterest in your browser with your real account & saved boards"
        >
          <span>📌 Pinterest</span>
          <ExternalLink size={10} className="opacity-80" />
        </button>

        <button
          type="button"
          onClick={handleLaunchGoogleImages}
          className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border flex items-center gap-1.5 shadow-2xs hover:opacity-90 transition-all shrink-0 active:scale-95"
          style={{
            background: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-main)',
          }}
          title="Search Google Images in your default browser"
        >
          <span>🔍 Google Img</span>
          <ExternalLink size={10} className="opacity-70" />
        </button>

        <button
          type="button"
          onClick={handleLaunchArtStation}
          className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border flex items-center gap-1.5 shadow-2xs hover:opacity-90 transition-all shrink-0 active:scale-95"
          style={{
            background: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-main)',
          }}
          title="Search ArtStation in your default browser"
        >
          <span>🎨 ArtStation</span>
          <ExternalLink size={10} className="opacity-70" />
        </button>

        {/* Sleep Tab RAM Saver Toggle */}
        <button
          type="button"
          onClick={() => {
            const next = !isBrowserHibernated;
            setBrowserIsHibernated(next);
            showToast(next ? 'Reference browser put to sleep (0 MB RAM)' : 'Reference browser woken up!');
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
              : 'Sleep tab to free RAM & CPU while sketching'
          }
        >
          {isBrowserHibernated ? <Zap size={12} /> : <Moon size={12} />}
          <span className="hidden xl:inline">{isBrowserHibernated ? 'Wake' : 'Sleep'}</span>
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

      {/* Mode Switcher & Quick Tags Bar */}
      <div
        className="px-3 py-1.5 border-b flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0 text-xs"
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-1 shrink-0 mr-1">
          <button
            type="button"
            onClick={() => setActiveMode('grid')}
            className={`px-2 py-0.5 rounded-md text-[11px] font-semibold flex items-center gap-1 transition-all ${
              activeMode === 'grid' ? 'shadow-2xs' : 'opacity-70 hover:opacity-100'
            }`}
            style={{
              background: activeMode === 'grid' ? 'var(--accent)' : 'transparent',
              color: activeMode === 'grid' ? '#FFFFFF' : 'var(--text-main)',
            }}
          >
            <ImageIcon size={11} />
            <span>Reference Grid</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveMode('web')}
            className={`px-2 py-0.5 rounded-md text-[11px] font-semibold flex items-center gap-1 transition-all ${
              activeMode === 'web' ? 'shadow-2xs' : 'opacity-70 hover:opacity-100'
            }`}
            style={{
              background: activeMode === 'web' ? 'var(--accent)' : 'transparent',
              color: activeMode === 'web' ? '#FFFFFF' : 'var(--text-main)',
            }}
          >
            <Globe size={11} />
            <span>3D Poser / Web</span>
          </button>
        </div>

        <div className="h-3 w-[1px] opacity-30 mx-0.5" style={{ background: 'var(--border-subtle)' }} />

        {/* Artist Search Presets */}
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          {ARTIST_PRESET_TAGS.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => {
                setQuery(tag);
                setActiveMode('grid');
                void fetchReferences(tag);
              }}
              className="px-2 py-0.5 rounded text-[10px] font-medium border hover:opacity-85 shrink-0 transition-opacity"
              style={{
                background: query === tag ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                borderColor: query === tag ? 'var(--accent)' : 'var(--border-subtle)',
                color: query === tag ? 'var(--accent)' : 'var(--text-main)',
              }}
            >
              {tag}
            </button>
          ))}
        </div>
      </div>

      {/* Main Content Area: Hibernated Sleeping State OR Active Grid / Web */}
      {isBrowserHibernated ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center select-none">
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center mb-3 shadow-xs"
            style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            <Moon size={24} />
          </div>
          <h3 className="text-sm font-bold tracking-tight mb-1" style={{ color: 'var(--text-main)' }}>
            Reference Browser is Sleeping
          </h3>
          <p className="text-xs max-w-xs mb-4 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            0 MB RAM used so 100% of your GPU & memory is dedicated to fluid sketching.
          </p>
          <button
            type="button"
            onClick={() => setBrowserIsHibernated(false)}
            className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white flex items-center gap-1.5 shadow-xs hover:opacity-90 active:scale-95"
            style={{ background: 'var(--accent)' }}
          >
            <Zap size={13} />
            <span>Wake Up Browser</span>
          </button>
        </div>
      ) : activeMode === 'grid' ? (
        /* Pinterest-style Reference Gallery Grid */
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Helpful Tips Header */}
          <div
            className="px-3 py-1 text-[11px] flex items-center justify-between border-b shrink-0 font-medium"
            style={{
              background: 'var(--accent-soft)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--accent)',
            }}
          >
            <div className="flex items-center gap-1.5">
              <Sparkles size={12} />
              <span>Hover any image to click "+ Canvas", or drag directly onto your board!</span>
            </div>
            <button
              type="button"
              onClick={handleLaunchPinterest}
              className="text-[10px] underline hover:opacity-80 shrink-0 hidden sm:inline"
            >
              Open on Pinterest →
            </button>
          </div>

          {/* Grid Container */}
          <div className="flex-1 overflow-y-auto p-2.5">
            {loading && results.length === 0 ? (
              <div className="h-64 flex flex-col items-center justify-center gap-2 text-muted">
                <Loader2 size={24} className="animate-spin text-accent" />
                <span className="text-xs">Searching visual references for "{query}"...</span>
              </div>
            ) : searchError ? (
              <div className="h-48 flex flex-col items-center justify-center gap-2 text-center p-4">
                <p className="text-xs font-semibold" style={{ color: 'var(--accent)' }}>
                  {searchError}
                </p>
                <button
                  type="button"
                  onClick={() => void fetchReferences(query)}
                  className="px-3 py-1 rounded-lg text-xs font-medium border"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  Retry Search
                </button>
              </div>
            ) : results.length === 0 ? (
              <div className="h-48 flex flex-col items-center justify-center gap-2 text-center text-muted">
                <span className="text-xs">No references found for "{query}".</span>
                <span className="text-[11px]">Try clicking one of the tags above or launch Pinterest!</span>
              </div>
            ) : (
              <div className="columns-2 sm:columns-2 md:columns-2 lg:columns-3 gap-2 space-y-2">
                {results.map((img) => (
                  <div
                    key={img.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/uri-list', img.url);
                      e.dataTransfer.setData('text/html', `<img src="${img.url}" alt="${img.title}" />`);
                    }}
                    className="group relative break-inside-avoid rounded-xl overflow-hidden border cursor-grab active:cursor-grabbing transition-transform hover:-translate-y-0.5 shadow-2xs"
                    style={{
                      background: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <img
                      src={img.thumbnail || img.url}
                      alt={img.title}
                      loading="lazy"
                      className="w-full h-auto object-cover block"
                    />

                    {/* Hover Overlay with Add to Canvas Button */}
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity p-2 flex flex-col justify-between">
                      <div className="flex items-center justify-end">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleAddImageToCanvas(img);
                          }}
                          className="px-2 py-1 rounded-lg text-[11px] font-bold text-white flex items-center gap-1 shadow-md hover:scale-105 active:scale-95 transition-transform"
                          style={{ background: 'var(--accent)' }}
                          title="Drop this reference image onto your Canvas"
                        >
                          <Plus size={12} />
                          <span>Canvas</span>
                        </button>
                      </div>

                      <div className="text-white text-[10px] drop-shadow-md">
                        <p className="font-semibold truncate">{img.title || 'Reference'}</p>
                        {img.creator && <p className="opacity-80 truncate text-[9px]">{img.creator}</p>}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Web Embed Mode (PoseMyArt 3D Poser & embeddable sites) */
        <div className="flex-1 flex flex-col bg-white overflow-hidden relative">
          <div
            className="px-3 py-1.5 border-b flex items-center gap-2 text-xs"
            style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
          >
            <input
              type="text"
              value={webUrl}
              onChange={(e) => setWebUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleNavigateWeb(webUrl);
              }}
              placeholder="Enter embeddable reference URL..."
              className="flex-1 px-2 py-1 rounded border text-xs outline-none bg-white"
              style={{ borderColor: 'var(--border-subtle)' }}
            />
            <button
              type="button"
              onClick={() => handleNavigateWeb(webUrl)}
              className="px-2 py-1 rounded text-xs font-semibold text-white"
              style={{ background: 'var(--accent)' }}
            >
              Go
            </button>
            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              className="p-1 rounded hover:opacity-75"
              style={{ color: 'var(--text-muted)' }}
              title="Reload preview"
            >
              <RotateCw size={12} />
            </button>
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
