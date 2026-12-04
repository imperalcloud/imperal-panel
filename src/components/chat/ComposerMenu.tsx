'use client';
import { useState, useRef, useEffect, useCallback } from 'react';
import { MoreVertical, Send } from 'lucide-react';
import ConnectTelegramModal from './ConnectTelegramModal';

/**
 * Composer overflow menu (the ⋮ next to the mic / send). A glass popover that
 * opens upward, holding connector & chat options. Built to grow, add entries
 * to the list as new options arrive. First entry: Connect Telegram.
 */
export default function ComposerMenu() {
  const [open, setOpen] = useState(false);
  const [modal, setModal] = useState(false);
  const [linked, setLinked] = useState<boolean | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  const refreshStatus = useCallback(async () => {
    try {
      const r = await fetch('/api/connectors/telegram/status');
      if (r.ok) { const d = await r.json(); setLinked(!!d.linked); }
      else setLinked(null);
    } catch { setLinked(null); }
  }, []);

  // Lazily load the binding dot the first time the menu opens.
  useEffect(() => { if (open && linked === null) refreshStatus(); }, [open, linked, refreshStatus]);

  // Close on outside click / Escape.
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="More options"
        aria-haspopup="menu"
        aria-expanded={open}
        className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
          open ? 'bg-gray-800 text-gray-200' : 'text-gray-500 hover:text-gray-300 hover:bg-gray-800/70'
        }`}
      >
        <MoreVertical className="w-5 h-5" />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute bottom-full right-0 mb-2 w-60 max-w-[calc(100vw-3rem)] origin-bottom-right rounded-2xl border border-gray-700/60 bg-gray-900/90 backdrop-blur-xl shadow-2xl shadow-black/40 p-1.5 z-50 animate-[popIn_.16s_cubic-bezier(.16,1,.3,1)]"
        >
          <p className="px-2.5 pt-1 pb-1.5 text-[10px] font-medium uppercase tracking-wider text-gray-500">
            Connectors
          </p>

          <button
            role="menuitem"
            onClick={() => { setModal(true); setOpen(false); }}
            className="group w-full flex items-center gap-3 px-2.5 py-2 rounded-xl text-left hover:bg-gray-800/70 transition-colors"
          >
            <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-sky-500 to-blue-600 flex items-center justify-center shadow-md shadow-blue-600/20 shrink-0">
              <Send className="w-4 h-4 text-body -rotate-12" />
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-sm text-gray-100">Connect Telegram</span>
              <span className="block text-xs text-gray-500 truncate">
                {linked === true ? 'Linked, manage or unlink' : linked === false ? 'Chat with Webbee in Telegram' : 'Link your account'}
              </span>
            </span>
            <span
              className={`shrink-0 w-2 h-2 rounded-full transition-colors ${linked ? 'bg-green-400 shadow-[0_0_6px] shadow-green-400/60' : 'bg-gray-600'}`}
              aria-hidden
            />
          </button>
        </div>
      )}

      <ConnectTelegramModal
        open={modal}
        onClose={() => { setModal(false); refreshStatus(); }}
        onChanged={refreshStatus}
      />
    </div>
  );
}
