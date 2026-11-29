import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Bold, ChevronDown, Search } from 'lucide-react';
import { CanvasCard } from './CanvasCard';
import { isFreshItem, useCanvasStore } from '../store/useCanvasStore';
import { listSystemFontsNative } from '../utils/desktop';
import type { TextItem } from '../types/canvas';

const FONT_SIZES = [
  { label: 'S', size: 14 },
  { label: 'M', size: 20 },
  { label: 'L', size: 28 },
  { label: 'XL', size: 38 },
];

const CURATED_FONTS = [
  { label: 'Studio Sans', family: 'Inter, system-ui, sans-serif' },
  { label: 'Editorial Serif', family: 'Georgia, "Times New Roman", serif' },
  { label: 'Handwritten', family: '"Segoe Script", "Comic Sans MS", cursive' },
  { label: 'Typewriter Mono', family: 'Consolas, "Courier New", monospace' },
  { label: 'Rounded Soft', family: '"Trebuchet MS", "Segoe UI", sans-serif' },
];

/**
 * Clean, frameless floating canvas text (like FigJam / Milanote headings & annotations).
 * Completely transparent when unselected; shows a compact format bar + system font picker when selected.
 */
export const TextCard: React.FC<{ item: TextItem }> = ({ item }) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const selectedIds = useCanvasStore((s) => s.selectedIds);
  const updateItem = useCanvasStore((s) => s.updateItem);
  const isSelected = selectedIds.includes(item.id);

  const [fontMenuOpen, setFontMenuOpen] = useState(false);
  const [fontSearch, setFontSearch] = useState('');
  const [visibleFontCount, setVisibleFontCount] = useState(40);
  const [hoveredFont, setHoveredFont] = useState<string | null>(null);
  const [systemFonts, setSystemFonts] = useState<string[]>([]);
  const [loadingFonts, setLoadingFonts] = useState(false);

  // Auto-focus ONLY freshly created empty text items when single-selected (never steal focus during marquee multi-select!)
  useEffect(() => {
    if (isSelected && selectedIds.length === 1 && item.content === '' && isFreshItem(item.id)) {
      textareaRef.current?.focus();
    }
  }, [isSelected, selectedIds.length, item.content, item.id]);

  useEffect(() => {
    if (!isSelected) setFontMenuOpen(false);
  }, [isSelected]);

  const openFontPicker = async () => {
    const nextOpen = !fontMenuOpen;
    setFontMenuOpen(nextOpen);
    if (nextOpen && systemFonts.length === 0 && !loadingFonts) {
      setLoadingFonts(true);
      const loaded = await listSystemFontsNative();
      setSystemFonts(loaded);
      setLoadingFonts(false);
    }
  };

  const filteredSystemFonts = useMemo(() => {
    const q = fontSearch.trim().toLowerCase();
    if (!q) return systemFonts;
    return systemFonts.filter((f) => f.toLowerCase().includes(q));
  }, [systemFonts, fontSearch]);

  const activeFontLabel = useMemo(() => {
    if (!item.fontFamily) return 'Sans';
    const curated = CURATED_FONTS.find((f) => f.family === item.fontFamily);
    if (curated) return curated.label.split(' ')[0];
    return item.fontFamily.replace(/["']/g, '').split(',')[0].slice(0, 12);
  }, [item.fontFamily]);

  return (
    <CanvasCard
      item={item}
      minWidth={90}
      minHeight={42}
      style={{
        background: 'transparent',
        border: 'none',
        boxShadow: 'none',
      }}
    >
      <div className="relative w-full h-full flex flex-col">
        {/* Compact Floating Format Bar when selected */}
        {isSelected && (
          <div
            data-no-drag="true"
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute -top-9 left-0 flex items-center gap-1 px-1.5 py-1 rounded-xl border shadow-md z-50"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            {/* Font Picker Button */}
            <div className="relative">
              <button
                type="button"
                onClick={() => void openFontPicker()}
                className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold flex items-center gap-1 hover:bg-black/5 max-w-[92px]"
                style={{
                  background: fontMenuOpen ? 'var(--accent-soft)' : 'transparent',
                  color: fontMenuOpen ? 'var(--accent)' : 'var(--text-main)',
                  fontFamily: item.fontFamily || undefined,
                }}
                title="Choose font (Studio + Installed PC Fonts)"
              >
                <span className="truncate">{activeFontLabel}</span>
                <ChevronDown size={10} className="shrink-0 opacity-65" />
              </button>

              {fontMenuOpen && (
                <div
                  onWheel={(e) => e.stopPropagation()}
                  className="absolute top-7 left-0 w-60 max-h-72 rounded-2xl border shadow-2xl p-1.5 flex flex-col gap-1 z-[70]"
                  style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
                >
                  <div
                    className="flex items-center gap-1 px-2 py-1 rounded-lg border shrink-0"
                    style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                  >
                    <Search size={11} style={{ color: 'var(--text-muted)' }} />
                    <input
                      type="text"
                      value={fontSearch}
                      onChange={(e) => {
                        setFontSearch(e.target.value);
                        setVisibleFontCount(40);
                      }}
                      placeholder="Search PC fonts..."
                      className="w-full bg-transparent text-[11px] outline-none"
                      style={{ color: 'var(--text-main)' }}
                    />
                  </div>

                  {/* Live Single-Font Preview Strip (zero lag, previews any hovered PC font accurately!) */}
                  <div
                    className="px-2.5 py-1.5 rounded-xl border shrink-0 overflow-hidden"
                    style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="text-[8.5px] font-bold uppercase tracking-wider opacity-55">
                      Live Preview
                    </div>
                    <div
                      className="text-sm leading-snug truncate pt-0.5"
                      style={{
                        fontFamily: hoveredFont || item.fontFamily || undefined,
                        color: 'var(--text-main)',
                      }}
                    >
                      {item.content.trim().slice(0, 24) || 'AaBbCc 123 Sparkie'}
                    </div>
                  </div>

                  <div
                    onWheel={(e) => e.stopPropagation()}
                    className="overflow-y-auto flex-1 flex flex-col gap-0.5 pr-0.5"
                  >
                    <div className="text-[9px] font-bold uppercase tracking-wider px-2 pt-1 pb-0.5 opacity-60">
                      Studio Presets
                    </div>
                    {CURATED_FONTS.map((f) => {
                      const active = item.fontFamily === f.family;
                      return (
                        <button
                          key={f.label}
                          type="button"
                          onMouseEnter={() => setHoveredFont(f.family)}
                          onMouseLeave={() => setHoveredFont(null)}
                          onClick={() => {
                            updateItem(item.id, { fontFamily: f.family });
                            setFontMenuOpen(false);
                          }}
                          className="w-full text-left px-2 py-1.5 rounded-lg text-xs leading-snug truncate hover:bg-black/5 transition-colors shrink-0"
                          style={{
                            fontFamily: f.family,
                            background: active ? 'var(--accent-soft)' : undefined,
                            color: active ? 'var(--accent)' : 'var(--text-main)',
                          }}
                        >
                          {f.label}
                        </button>
                      );
                    })}

                    <div className="text-[9px] font-bold uppercase tracking-wider px-2 pt-2 pb-0.5 opacity-60">
                      Installed on PC {loadingFonts ? '(loading...)' : `(${filteredSystemFonts.length})`}
                    </div>
                    {filteredSystemFonts.slice(0, visibleFontCount).map((fam) => {
                      const cssFam = `"${fam}", sans-serif`;
                      const active = item.fontFamily === cssFam;
                      return (
                        <button
                          key={fam}
                          type="button"
                          onMouseEnter={() => setHoveredFont(cssFam)}
                          onMouseLeave={() => setHoveredFont(null)}
                          onClick={() => {
                            updateItem(item.id, { fontFamily: cssFam });
                            setFontMenuOpen(false);
                          }}
                          className="w-full text-left px-2 py-1.5 rounded-lg text-[11px] leading-snug truncate hover:bg-black/5 transition-colors shrink-0"
                          style={{
                            background: active ? 'var(--accent-soft)' : undefined,
                            color: active ? 'var(--accent)' : 'var(--text-main)',
                          }}
                        >
                          {fam}
                        </button>
                      );
                    })}
                    {filteredSystemFonts.length > visibleFontCount && (
                      <button
                        type="button"
                        onClick={() => setVisibleFontCount((c) => c + 60)}
                        className="w-full py-1.5 mt-0.5 rounded-lg text-[10px] font-semibold hover:opacity-85 shrink-0"
                        style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                      >
                        Load more ({filteredSystemFonts.length - visibleFontCount} remaining)
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="w-px h-3.5" style={{ background: 'var(--border-subtle)' }} />

            {FONT_SIZES.map((fs) => (
              <button
                key={fs.label}
                type="button"
                onClick={() => updateItem(item.id, { fontSize: fs.size })}
                className="px-1.5 py-0.5 rounded-md text-[10px] font-bold transition-colors"
                style={{
                  background: item.fontSize === fs.size ? 'var(--accent-soft)' : 'transparent',
                  color: item.fontSize === fs.size ? 'var(--accent)' : 'var(--text-muted)',
                }}
              >
                {fs.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => updateItem(item.id, { bold: !item.bold })}
              className="p-1 rounded-md transition-colors"
              style={{
                background: item.bold ? 'var(--accent-soft)' : 'transparent',
                color: item.bold ? 'var(--accent)' : 'var(--text-muted)',
              }}
              title="Bold"
            >
              <Bold size={11} />
            </button>

            <label
              className="relative w-4 h-4 rounded-full border border-black/15 overflow-hidden cursor-pointer shrink-0 ml-0.5"
              title="Text color"
            >
              <input
                type="color"
                value={item.color}
                onChange={(e) => updateItem(item.id, { color: e.target.value })}
                className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
              />
              <span className="block w-full h-full" style={{ background: item.color }} />
            </label>
          </div>
        )}

        <textarea
          ref={textareaRef}
          value={item.content}
          onChange={(e) => updateItem(item.id, { content: e.target.value })}
          placeholder="Type text..."
          className="w-full h-full bg-transparent outline-none resize-none leading-snug px-1.5 py-1 placeholder:opacity-45"
          style={{
            fontSize: `${item.fontSize}px`,
            fontFamily: item.fontFamily || undefined,
            fontWeight: item.bold ? 700 : 500,
            color: item.color,
          }}
        />
      </div>
    </CanvasCard>
  );
};
