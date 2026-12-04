'use client';
import { useState, useEffect, useCallback } from 'react';
import { loadVoicePrefs, saveVoicePrefs, VoicePrefs } from '@/lib/voice-prefs';

interface Voice { id: string; label: string; }

const SPEED_OPTIONS = [1, 1.2, 1.5, 2];

export default function VoiceSettings() {
  const [notEntitled, setNotEntitled] = useState(false);
  const [voices, setVoices] = useState<Voice[]>([]);
  const [prefs, setPrefs] = useState<VoicePrefs>(() => loadVoicePrefs());
  // "Webbee replies with voice", durable, server-persisted (syncs across devices).
  const [replyOn, setReplyOn] = useState<boolean>(() => loadVoicePrefs().enabled);
  const [samplePlaying, setSamplePlaying] = useState(false);
  // The sample could not be made or played: said beside the button, never a spinner that stays.
  const [sampleFailed, setSampleFailed] = useState(false);
  // What exactly went wrong, shown with the line: an HTTP status, the browser's media error, or why play() refused.
  const [sampleWhy, setSampleWhy] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/voice/voices')
      .then(res => {
        if (res.status === 403) { setNotEntitled(true); return null; }
        if (!res.ok) return null;
        return res.json();
      })
      .then((data: Voice[] | null) => { if (data) setVoices(data); })
      .catch(() => {})
      .finally(() => setLoading(false));

    // Pull the server-persisted reply preference and mirror it into the local
    // voice-prefs the player reads, so autoplay reflects it on every device.
    fetch('/api/voice/reply-pref')
      .then(res => res.ok ? res.json() : null)
      .then((d: { reply_mode?: string } | null) => {
        if (!d) return;
        const on = d.reply_mode === 'on';
        setReplyOn(on);
        setPrefs(prev => {
          const next = { ...prev, enabled: on, autoplay: on };
          saveVoicePrefs(next);
          return next;
        });
      })
      .catch(() => {});
  }, []);

  const update = useCallback((patch: Partial<VoicePrefs>) => {
    setPrefs(prev => {
      const next = { ...prev, ...patch };
      saveVoicePrefs(next);
      return next;
    });
  }, []);

  const toggleReply = useCallback(async () => {
    const on = !replyOn;
    setReplyOn(on);
    update({ enabled: on, autoplay: on });
    try {
      await fetch('/api/voice/reply-pref', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: on ? 'on' : 'off' }),
      });
    } catch { /* local mirror already applied; will re-sync on next load */ }
  }, [replyOn, update]);

  const playSample = useCallback(async () => {
    if (samplePlaying) return;
    setSamplePlaying(true);
    setSampleFailed(false);
    const failed = (why: string) => {
      console.warn('[VoiceSettings] sample failed:', why);
      setSamplePlaying(false); setSampleWhy(why); setSampleFailed(true);
    };
    let heard = false; // the sample started to sound
    let audio: HTMLAudioElement | null = null;
    let url = '';
    // The element lives in the document while it plays and is taken out after.
    // Owner report 2026-11-22 (Chrome 158): an element made with `new Audio()`
    // and never attached had its play() rejected with "AbortError: The play()
    // request was interrupted because the media was removed from the
    // document" - while the sound went on playing.
    const done = () => {
      setSamplePlaying(false);
      if (audio && audio instanceof Node) audio.remove();
      if (url) URL.revokeObjectURL(url);
    };
    // Is the sample sounding, whatever a promise or an event said?
    const sounding = () => heard || (!!audio && (audio.currentTime > 0 || audio.paused === false));
    try {
      const res = await fetch('/api/voice/speak', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: 'Hi, I am Webbee. This is how I sound.', voice: prefs.voice }),
      });
      if (!res.ok) { failed(`the server answered ${res.status}`); return; }
      const blob = await res.blob();
      url = URL.createObjectURL(blob);
      audio = new Audio(url);
      const el = audio;
      if (el instanceof Node) { el.hidden = true; document.body.appendChild(el); }
      el.onplaying = () => { heard = true; };
      el.onended = done;
      el.onerror = () => {
        if (sounding()) {
          console.warn('[VoiceSettings] audio error after the sample started', el.error?.code, el.error?.message);
          done();
          return;
        }
        done();
        failed(`audio error ${el.error?.code ?? '?'}: ${el.error?.message || 'no detail'}`);
      };
      await el.play();
    } catch (err) {
      const e = err as { name?: string; message?: string };
      if (sounding()) {
        // "Could not play" is said only when nothing is heard: a rejected
        // play() whose sound is running ends by itself on `ended`.
        console.warn('[VoiceSettings] play() rejected while the sample sounds:', e?.name, e?.message);
        return;
      }
      done();
      failed(`${e?.name || 'error'}: ${e?.message || 'no detail'}`);
    }
  }, [prefs.voice, samplePlaying]);

  if (loading) {
    return (
      <section className="mb-8">
        <h2 className="text-sm font-medium text-gray-300 uppercase tracking-wider mb-4">Voice</h2>
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
          <div className="flex items-center gap-2 text-sm text-gray-500">
            <div className="animate-spin w-4 h-4 border-2 border-gray-700 border-t-blue-500 rounded-full" />
            Loading...
          </div>
        </div>
      </section>
    );
  }

  // Voice unavailable (admin master-switch off OR no voice:use): hide entirely.
  if (notEntitled) return null;

  return (
    <section className="mb-8">
      <h2 className="text-sm font-medium text-gray-300 uppercase tracking-wider mb-4">Voice</h2>

      <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 space-y-4">

        {/* Webbee replies with voice (server-persisted) */}
        <div className="flex items-center justify-between">
          <div>
            <span className="text-sm text-gray-200">Webbee replies with voice</span>
            <p className="text-xs text-gray-500 mt-0.5">Play spoken answers aloud automatically</p>
          </div>
          <button
            onClick={toggleReply}
            aria-pressed={replyOn}
            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
              replyOn ? 'bg-blue-600' : 'bg-gray-600'
            }`}
          >
            <span className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform ${
              replyOn ? 'translate-x-5' : 'translate-x-0.5'
            }`} />
          </button>
        </div>

        <div className="border-t border-gray-800" />

        {/* Voice picker + Play sample */}
        <div>
          <label className="block text-sm text-gray-200 mb-1.5">Voice</label>
          <div className="flex items-center gap-2">
            <select
              value={prefs.voice}
              onChange={e => update({ voice: e.target.value })}
              className="w-full sm:w-56 bg-gray-800 border border-gray-700 rounded-lg px-3 py-1.5 text-sm text-gray-200 focus:outline-none focus:border-blue-500 transition-colors"
            >
              {voices.map(v => (
                <option key={v.id} value={v.id}>{v.label}</option>
              ))}
            </select>
            <button
              onClick={playSample}
              disabled={samplePlaying}
              className="px-3 py-1.5 text-xs rounded-lg border border-gray-700 text-gray-400 hover:border-blue-500/50 hover:text-blue-300 transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              {samplePlaying ? (
                <span className="flex items-center gap-1">
                  <span className="animate-spin w-3 h-3 border border-gray-600 border-t-blue-400 rounded-full" />
                  Playing…
                </span>
              ) : 'Play sample'}
            </button>
            {sampleFailed && (
              <span role="alert" className="text-xs text-red-400 whitespace-nowrap">
                Could not play the sample. Try again.{sampleWhy ? ` (${sampleWhy})` : ''}
              </span>
            )}
          </div>
        </div>

        <div className="border-t border-gray-800" />

        {/* Show transcript before sending */}
        <div className="flex items-center justify-between">
          <div>
            <span className="text-sm text-gray-200">Show transcript before sending</span>
            <p className="text-xs text-gray-500 mt-0.5">Review voice-to-text before submitting</p>
          </div>
          <button
            onClick={() => update({ reviewBeforeSend: !prefs.reviewBeforeSend })}
            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
              prefs.reviewBeforeSend ? 'bg-blue-600' : 'bg-gray-600'
            }`}
          >
            <span className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform ${
              prefs.reviewBeforeSend ? 'translate-x-5' : 'translate-x-0.5'
            }`} />
          </button>
        </div>

        <div className="border-t border-gray-800" />

        {/* Default speed */}
        <div>
          <label className="block text-sm text-gray-200 mb-1.5">Default speed</label>
          <select
            value={prefs.defaultSpeed}
            onChange={e => update({ defaultSpeed: Number(e.target.value) })}
            className="w-full sm:w-40 bg-gray-800 border border-gray-700 rounded-lg px-3 py-1.5 text-sm text-gray-200 focus:outline-none focus:border-blue-500 transition-colors"
          >
            {SPEED_OPTIONS.map(s => (
              <option key={s} value={s}>{s}×</option>
            ))}
          </select>
        </div>

      </div>
    </section>
  );
}
