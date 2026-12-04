'use client';
import { useRef, useState, useCallback, useEffect, useImperativeHandle, forwardRef } from 'react';
import { loadVoicePrefs } from '@/lib/voice-prefs';
import VoiceRecorderButton from './VoiceRecorderButton';
import ComposerMenu from './ComposerMenu';
import { useAttachments, AttachmentChips, AttachButton, type ReadyAttachment } from './AttachFileButton';
import { useVoiceAvailable } from '@/hooks/use-voice-available';

export interface ChatInputHandle {
  getValue: () => string;
  setValue: (text: string) => void;
  focus: () => void;
}

interface Props {
  onSend: (text: string, attachments?: ReadyAttachment[]) => void;
  sending: boolean;
  onStop?: () => void;
  placeholder?: string;
}

const ChatInput = forwardRef<ChatInputHandle, Props>(({ onSend, sending, onStop, placeholder = 'Ask anything...' }, fwdRef) => {
  const ref = useRef<HTMLTextAreaElement>(null);
  // True while the voice recorder is recording or transcribing, hides the
  // composer's own send button so only the recorder's send is shown.
  const [recorderActive, setRecorderActive] = useState(false);
  const voiceAvailable = useVoiceAvailable();
  // File Mage front door: paperclip attachments (upload → File Reader).
  const att = useAttachments();
  // Paste a screenshot (Cmd/Ctrl+V) or drag files onto the composer, the
  // discoverable way most users attach; routes to the same File Reader ingest.
  const [dragOver, setDragOver] = useState(false);
  const onPaste = useCallback((e: React.ClipboardEvent) => {
    const files = e.clipboardData?.files;
    if (files && files.length) { att.pick(files); e.preventDefault(); }
  }, [att]);
  const onDropFiles = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const files = e.dataTransfer?.files;
    if (files && files.length) att.pick(files);
  }, [att]);

  const resize = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    // the textarea's CSS max-height is the single authoritative source for the cap
    const max = parseFloat(getComputedStyle(el).maxHeight);
    const cap = Number.isFinite(max) ? max : 144; // fallback if the max-h class ever goes missing
    el.style.height = Math.min(el.scrollHeight, cap) + 'px';
  }, []);

  useImperativeHandle(fwdRef, () => ({
    getValue: () => ref.current?.value || '',
    setValue: (text: string) => {
      if (ref.current) {
        ref.current.value = text;
        resize();
      }
    },
    focus: () => ref.current?.focus(),
  }));

  // Send the current text plus any ready attachments (paperclip). takeReady()
  // returns the uploaded file_ids and clears the chip strip, the message
  // carries them so the backend surfaces the files to Webbee.
  const submit = useCallback((text: string) => {
    onSend(text, att.takeReady());
    if (ref.current) {
      ref.current.value = '';
      resize();
      ref.current.focus();
    }
  }, [onSend, att, resize]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      const text = ref.current?.value.trim();
      // Allow sending with only attachments (no text) too.
      if (!sending && (text || att.hasReady())) {
        submit(text || '');
      }
    }
  }, [submit, sending, att]);

  const handleClick = useCallback(() => {
    const text = ref.current?.value.trim();
    if (!sending && (text || att.hasReady())) {
      submit(text || '');
    }
  }, [submit, sending, att]);

  const handleTranscript = useCallback((text: string) => {
    const prefs = loadVoicePrefs();
    if (prefs.reviewBeforeSend) {
      if (ref.current) {
        ref.current.value = text;
        resize();
        ref.current.focus();
      }
    } else {
      onSend(text);
    }
  }, [onSend, resize]);

  // Auto-focus on mount and after send completes
  useEffect(() => {
    ref.current?.focus();
  }, []);
  useEffect(() => {
    if (!sending) ref.current?.focus();
  }, [sending]);

  /**
   * Publish the composer's REAL height as `--imp-composer-h`.
   *
   * WHY: the Start button at the foot of the rail is sized to this block, so
   * that the rail's hairline and the composer's hairline are the SAME line
   * across the whole window. Hard-coding the number would hold only while the
   * field is one line tall -- type a paragraph, or attach a file and gain a
   * chip row, and the two rules would drift apart again. Measuring means the
   * alignment survives every state the composer has.
   *
   * A CSS variable rather than a prop because the two elements sit in
   * different branches of the layout: threading a measurement through the
   * chat provider, the page and the rail would couple four components to
   * answer one question the browser already knows.
   */
  const frameRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = frameRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const root = document.documentElement;
    const publish = () => {
      root.style.setProperty('--imp-composer-h', `${Math.round(el.getBoundingClientRect().height)}px`);
    };
    publish();
    const ro = new ResizeObserver(publish);
    ro.observe(el);
    return () => {
      ro.disconnect();
      // Leave no stale measurement behind for a route without a composer.
      root.style.removeProperty('--imp-composer-h');
    };
  }, []);

  return (
    <div
      ref={frameRef}
      /* NO top border.
         A hairline across the full width of the window drew a lid over the
         conversation and fenced the field in underneath it. What separates
         the composer from the thread now is the field's OWN elevation (see
         the shadow on .field-chrome below) -- the message list simply runs
         out of messages, which is what actually happens.
         The soft upward fade keeps text from colliding with the field as it
         scrolls past, doing the border's only useful job without the cage. */
      className="relative flex-shrink-0 bg-app px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4 sm:pt-4 sm:pb-[max(1rem,env(safe-area-inset-bottom))] md:px-6
        before:pointer-events-none before:absolute before:inset-x-0 before:bottom-full before:h-6
        before:bg-gradient-to-t before:from-[var(--imp-color-surface-0)] before:to-transparent">
      <div className="mx-auto max-w-3xl">
        <AttachmentChips att={att} />
        <div
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDropFiles}
          /* The field carries the weight the border used to: it is RAISED off
             the page instead of ruled off from it. The elevation, the focus
             halo and the drop-target state all live in `.composer-field`
             (globals.css) -- an arbitrary `shadow-[var(--imp-shadow-md)]`
             utility did not survive the build here and rendered dead flat. */
          className={`field-chrome composer-field relative flex items-end gap-2 rounded-[1.25rem] border px-4 py-2.5 ${
            dragOver ? 'is-drop-target' : ''
          }`}>
          <textarea
 ref={ref}
 defaultValue=""
 onInput={resize}
 onKeyDown={handleKeyDown}
 onPaste={onPaste}
 placeholder={placeholder}
 rows={1}
 className="flex-1 min-w-0 bg-transparent text-body text-sm leading-relaxed resize-none focus:outline-none min-h-[32px] max-h-[144px] py-1"
 />
          <AttachButton att={att} />
          <ComposerMenu />
          {voiceAvailable && <VoiceRecorderButton onTranscript={handleTranscript} onActiveChange={setRecorderActive} />}
          {!recorderActive && (
          <button
            onClick={sending && onStop ? onStop : handleClick}
            disabled={sending && !onStop}
            aria-label={sending && onStop ? 'Stop' : 'Send'}
            className={`shrink-0 w-8 h-8 rounded-lg flex items-center justify-center transition-all ${
              sending ? 'bg-blue-600 text-white'
                : 'bg-blue-600 hover:bg-blue-500 active:scale-95 text-white'
            }`}
          >
            {sending ? (
              onStop ? (
                <span className="relative flex items-center justify-center w-4 h-4" data-testid="stop-indicator">
                  <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                  <span className="absolute inset-0 flex items-center justify-center gap-[2px]" aria-hidden="true" data-testid="pause-icon">
                    <span className="block w-[2.5px] h-2 rounded-sm bg-white" />
                    <span className="block w-[2.5px] h-2 rounded-sm bg-white" />
                  </span>
                </span>
              ) : (
                <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
              )
            ) : (
              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                <path d="M3.478 2.404a.75.75 0 0 0-.926.941l2.432 7.905H13.5a.75.75 0 0 1 0 1.5H4.984l-2.432 7.905a.75.75 0 0 0 .926.94 60.519 60.519 0 0 0 18.445-8.986.75.75 0 0 0 0-1.218A60.517 60.517 0 0 0 3.478 2.404Z" />
              </svg>
            )}
          </button>
          )}
        </div>
      </div>
    </div>
  );
});

ChatInput.displayName = 'ChatInput';
export default ChatInput;
