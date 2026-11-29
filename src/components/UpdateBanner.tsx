import React, { useEffect, useState } from 'react';
import { Download, RefreshCw, Sparkles, X } from 'lucide-react';
import { isTauriRuntime } from '../utils/desktop';
import { useCanvasStore } from '../store/useCanvasStore';

interface AvailableUpdate {
  version: string;
  body?: string;
  downloadAndInstall: (onEvent?: (event: any) => void) => Promise<void>;
}

export const UpdateBanner: React.FC = () => {
  const showToast = useCanvasStore((s) => s.showToast);
  const [update, setUpdate] = useState<AvailableUpdate | null>(null);
  const [installing, setInstalling] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    let cancelled = false;

    let lastCheckedAt = 0;

    const runCheck = async (manual = false) => {
      try {
        lastCheckedAt = Date.now();
        if (manual) showToast('Checking for Sparkie updates...');
        const { check } = await import('@tauri-apps/plugin-updater');
        const res = await check();
        if (cancelled) return;
        if (res) {
          setDismissed(false);
          setUpdate(res as unknown as AvailableUpdate);
        } else if (manual) {
          showToast('Sparkie is up to date ✦');
        }
      } catch {
        if (manual && !cancelled) {
          showToast('Could not check for updates right now');
        }
      }
    };

    // Auto-check 1.5s after launch, every 30 min while open, and on window focus (10 min throttle)
    const timer = setTimeout(() => {
      void runCheck(false);
    }, 1500);

    const interval = setInterval(() => {
      void runCheck(false);
    }, 30 * 60 * 1000);

    const onFocus = () => {
      if (Date.now() - lastCheckedAt > 10 * 60 * 1000) {
        void runCheck(false);
      }
    };

    const onManualCheck = () => {
      void runCheck(true);
    };
    window.addEventListener('sparkie-check-updates', onManualCheck);
    window.addEventListener('focus', onFocus);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      clearInterval(interval);
      window.removeEventListener('sparkie-check-updates', onManualCheck);
      window.removeEventListener('focus', onFocus);
    };
  }, [showToast]);

  if (!update || dismissed) return null;

  const handleInstall = async () => {
    if (installing) return;
    setInstalling(true);
    setProgress(0);
    try {
      let downloaded = 0;
      let total = 0;
      await update.downloadAndInstall((ev: any) => {
        if (ev?.event === 'Started') {
          total = ev.data?.contentLength ?? 0;
        } else if (ev?.event === 'Progress') {
          downloaded += ev.data?.chunkLength ?? 0;
          if (total > 0) {
            setProgress(Math.min(100, Math.round((downloaded / total) * 100)));
          }
        } else if (ev?.event === 'Finished') {
          setProgress(100);
        }
      });
      const { relaunch } = await import('@tauri-apps/plugin-process');
      await relaunch();
    } catch (err: any) {
      setInstalling(false);
      setProgress(null);
      showToast(err?.message || 'Could not install update');
    }
  };

  return (
    <div
      className="fixed bottom-4 left-4 z-[90] glass-panel rounded-2xl p-3 border shadow-xl flex items-center gap-3 max-w-xs select-none"
      style={{
        background: 'var(--bg-surface)',
        borderColor: 'var(--accent)',
        color: 'var(--text-main)',
      }}
    >
      <div
        className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 text-white"
        style={{ background: 'var(--accent)' }}
      >
        <Sparkles size={15} />
      </div>

      <div className="min-w-0 flex-1">
        <div className="text-xs font-bold truncate">
          Sparkie v{update.version} Available!
        </div>
        <div className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
          {installing
            ? progress !== null
              ? `Downloading update... ${progress}%`
              : 'Installing update...'
            : 'New brushes, fixes & studio polish'}
        </div>
        {installing && progress !== null && (
          <div className="mt-1.5 h-1.5 rounded-full overflow-hidden bg-black/10">
            <div
              className="h-full rounded-full transition-all duration-150"
              style={{ width: `${progress}%`, background: 'var(--accent)' }}
            />
          </div>
        )}
      </div>

      {!installing && (
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => void handleInstall()}
            className="px-2.5 py-1.5 rounded-xl text-[11px] font-semibold text-white flex items-center gap-1 hover:opacity-90"
            style={{ background: 'var(--accent)' }}
          >
            <Download size={11} />
            <span>Update</span>
          </button>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="w-6 h-6 rounded-lg flex items-center justify-center opacity-60 hover:opacity-100 hover:bg-black/5"
            title="Dismiss"
          >
            <X size={12} />
          </button>
        </div>
      )}

      {installing && (
        <RefreshCw size={14} className="animate-spin shrink-0" style={{ color: 'var(--accent)' }} />
      )}
    </div>
  );
};
