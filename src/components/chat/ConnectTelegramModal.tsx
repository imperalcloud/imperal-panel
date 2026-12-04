'use client';
import { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { X, Check, Loader2, ExternalLink, Send, Unplug } from 'lucide-react';

type Phase = 'loading' | 'connecting' | 'connected' | 'notEntitled' | 'error';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Fired when the binding changes (link/unlink) so the opener can refresh its dot. */
  onChanged?: () => void;
}

export default function ConnectTelegramModal({ open, onClose, onChanged }: Props) {
  const [phase, setPhase] = useState<Phase>('loading');
  const [deepLink, setDeepLink] = useState('');
  const [qr, setQr] = useState('');
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopPoll = useCallback(() => {
    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
  }, []);

  const mintLink = useCallback(async () => {
    setPhase('loading');
    setQr('');
    const res = await fetch('/api/connectors/telegram/link', { method: 'POST' });
    if (!res.ok) { setPhase('error'); return; }
    const data = await res.json().catch(() => ({}));
    const dl: string = data.deep_link || '';
    setDeepLink(dl);
    // Generate the QR locally (no network) so the single-use code never leaves the browser.
    try {
      const QRCode = (await import('qrcode')).default;
      setQr(await QRCode.toDataURL(dl, { margin: 1, width: 220, color: { dark: '#0b1220', light: '#ffffff' } }));
    } catch { setQr(''); }
    setPhase('connecting');
    stopPoll();
    pollRef.current = setInterval(async () => {
      try {
        const s = await fetch('/api/connectors/telegram/status');
        if (!s.ok) return;
        const sd = await s.json();
        if (sd.linked) { stopPoll(); setPhase('connected'); onChanged?.(); }
      } catch { /* keep polling */ }
    }, 2500);
  }, [stopPoll, onChanged]);

  const init = useCallback(async () => {
    setPhase('loading');
    const res = await fetch('/api/connectors/telegram/status');
    if (res.status === 403) { setPhase('notEntitled'); return; }
    if (!res.ok) { setPhase('error'); return; }
    const data = await res.json().catch(() => ({}));
    if (data.linked) { setPhase('connected'); return; }
    await mintLink();
  }, [mintLink]);

  useEffect(() => {
    if (!open) return;
    init();
    return () => stopPoll();
  }, [open, init, stopPoll]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const unlink = useCallback(async () => {
    await fetch('/api/connectors/telegram/unlink', { method: 'POST' });
    onChanged?.();
    await mintLink();
  }, [mintLink, onChanged]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm animate-[fadeIn_.15s_ease-out]" />

      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Connect Telegram"
        className="relative w-full max-w-sm rounded-2xl border border-gray-700/60 bg-gray-900/95 backdrop-blur-xl shadow-2xl shadow-black/50 p-6 animate-[popIn_.18s_cubic-bezier(.16,1,.3,1)]"
      >
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute top-3 right-3 w-7 h-7 rounded-lg flex items-center justify-center text-gray-500 hover:text-gray-200 hover:bg-gray-800 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2.5 mb-5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 flex items-center justify-center shadow-lg shadow-blue-600/30">
            <Send className="w-4 h-4 text-body -rotate-12" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-body leading-tight">Connect Telegram</h3>
            <p className="text-xs text-gray-500">Chat with Webbee from Telegram</p>
          </div>
        </div>

        {phase === 'loading' && (
          <div className="flex items-center justify-center py-10">
            <Loader2 className="w-5 h-5 animate-spin text-blue-400" />
          </div>
        )}

        {phase === 'notEntitled' && (
          <p className="text-sm text-gray-400 py-8 text-center">
            The Telegram connector is not available for your plan.
          </p>
        )}

        {phase === 'error' && (
          <div className="py-8 text-center space-y-3">
            <p className="text-sm text-gray-400">Something went wrong.</p>
            <button onClick={init} className="text-xs text-blue-400 hover:text-blue-300 transition-colors">
              Try again
            </button>
          </div>
        )}

        {phase === 'connecting' && (
          <div className="flex flex-col items-center text-center">
            {qr ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={qr} alt="Telegram link QR code" width={180} height={180}
                   className="rounded-xl ring-1 ring-gray-700/50 bg-white p-1.5" />
            ) : (
              <div className="w-[180px] h-[180px] rounded-xl bg-gray-800 flex items-center justify-center">
                <Loader2 className="w-5 h-5 animate-spin text-blue-400" />
              </div>
            )}
            <p className="text-xs text-gray-500 mt-3">Scan with your phone, or</p>
            <a
              href={deepLink}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-body text-sm font-medium shadow-lg shadow-blue-600/30 transition-all active:scale-95"
            >
              Open in Telegram <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <div className="mt-4 flex items-center gap-2 text-xs text-gray-500">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75 animate-ping" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-amber-400" />
              </span>
              Waiting for you to confirm in Telegram…
            </div>
          </div>
        )}

        {phase === 'connected' && (
          <div className="flex flex-col items-center text-center py-2">
            <div className="w-14 h-14 rounded-full bg-green-500/15 flex items-center justify-center mb-3 animate-[popIn_.3s_cubic-bezier(.16,1,.3,1)]">
              <Check className="w-7 h-7 text-green-400" />
            </div>
            <p className="text-sm font-medium text-body">Connected</p>
            <p className="text-xs text-gray-500 mt-0.5 mb-4">Your Telegram is linked to Imperal.</p>
            <button
              onClick={unlink}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-700 text-gray-400 hover:text-red-300 hover:border-red-500/40 text-xs transition-colors"
            >
              <Unplug className="w-3.5 h-3.5" /> Unlink
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
