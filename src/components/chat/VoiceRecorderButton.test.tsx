import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import VoiceRecorderButton from './VoiceRecorderButton';

// --- mock useVoiceRecorder ---
const mockStart = vi.fn();
const mockStop = vi.fn();
const mockCancel = vi.fn();

const mockRecorderState = {
  state: 'idle' as 'idle' | 'recording' | 'error',
  elapsedMs: 0,
  analyser: null as AnalyserNode | null,
  start: mockStart,
  stop: mockStop,
  cancel: mockCancel,
};

vi.mock('@/hooks/use-voice-recorder', () => ({
  useVoiceRecorder: () => mockRecorderState,
}));

beforeEach(() => {
  vi.clearAllMocks();
  mockRecorderState.state = 'idle';
  mockRecorderState.elapsedMs = 0;
  mockRecorderState.analyser = null;
  mockStop.mockResolvedValue(null);
});

describe('VoiceRecorderButton, idle state', () => {
  it('renders a mic button with aria-label matching /record/i', () => {
    render(<VoiceRecorderButton onTranscript={vi.fn()} />);
    expect(screen.getByRole('button', { name: /record/i })).toBeInTheDocument();
  });

  it('calls start() when mic button is clicked', () => {
    render(<VoiceRecorderButton onTranscript={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /record/i }));
    expect(mockStart).toHaveBeenCalledOnce();
  });
});

describe('VoiceRecorderButton, recording state', () => {
  beforeEach(() => {
    mockRecorderState.state = 'recording';
    mockRecorderState.elapsedMs = 7000;
  });

  it('shows elapsed time formatted as 0:07', () => {
    render(<VoiceRecorderButton onTranscript={vi.fn()} />);
    expect(screen.getByText('0:07')).toBeInTheDocument();
  });

  it('shows a cancel button', () => {
    render(<VoiceRecorderButton onTranscript={vi.fn()} />);
    expect(screen.getByRole('button', { name: /cancel/i })).toBeInTheDocument();
  });

  it('shows a send button', () => {
    render(<VoiceRecorderButton onTranscript={vi.fn()} />);
    expect(screen.getByRole('button', { name: /send voice/i })).toBeInTheDocument();
  });

  it('calls cancel() when cancel button is clicked', () => {
    render(<VoiceRecorderButton onTranscript={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }));
    expect(mockCancel).toHaveBeenCalledOnce();
  });

  it('renders the Waveform fallback bars without crashing when analyser is null', () => {
    // analyser stays null (no Web Audio), fallback CSS bars must render.
    expect(() => render(<VoiceRecorderButton onTranscript={vi.fn()} />)).not.toThrow();
    expect(screen.getByTestId('voice-waveform')).toBeInTheDocument();
  });

  it('calls onTranscript with the mocked transcript when send is clicked', async () => {
    const fakeBlob = new Blob(['audio'], { type: 'audio/webm' });
    mockStop.mockResolvedValue(fakeBlob);

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ text: 'hello world', lang: 'en', duration_s: 3 }),
    }) as any;

    const onTranscript = vi.fn();
    render(<VoiceRecorderButton onTranscript={onTranscript} />);
    fireEvent.click(screen.getByRole('button', { name: /send voice/i }));

    await waitFor(() => expect(onTranscript).toHaveBeenCalledWith('hello world'));
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/voice/stt',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('does NOT call onTranscript when fetch fails', async () => {
    const fakeBlob = new Blob(['audio'], { type: 'audio/webm' });
    mockStop.mockResolvedValue(fakeBlob);

    global.fetch = vi.fn().mockResolvedValue({ ok: false }) as any;

    const onTranscript = vi.fn();
    render(<VoiceRecorderButton onTranscript={onTranscript} />);
    fireEvent.click(screen.getByRole('button', { name: /send voice/i }));

    // Wait a tick for the async chain to settle
    await waitFor(() => expect(mockStop).toHaveBeenCalled());
    expect(onTranscript).not.toHaveBeenCalled();
  });

  it('does NOT call onTranscript when stop() returns null', async () => {
    mockStop.mockResolvedValue(null);
    const onTranscript = vi.fn();
    render(<VoiceRecorderButton onTranscript={onTranscript} />);
    fireEvent.click(screen.getByRole('button', { name: /send voice/i }));
    await waitFor(() => expect(mockStop).toHaveBeenCalled());
    expect(onTranscript).not.toHaveBeenCalled();
  });
});

describe('VoiceRecorderButton, onActiveChange (single send button)', () => {
  it('fires onActiveChange(true) when state becomes recording', () => {
    mockRecorderState.state = 'recording';
    const onActiveChange = vi.fn();
    render(<VoiceRecorderButton onTranscript={vi.fn()} onActiveChange={onActiveChange} />);
    expect(onActiveChange).toHaveBeenCalledWith(true);
  });

  it('fires onActiveChange(false) when idle', () => {
    mockRecorderState.state = 'idle';
    const onActiveChange = vi.fn();
    render(<VoiceRecorderButton onTranscript={vi.fn()} onActiveChange={onActiveChange} />);
    expect(onActiveChange).toHaveBeenCalledWith(false);
  });
});

describe('VoiceRecorderButton, transcribing feedback', () => {
  beforeEach(() => {
    mockRecorderState.state = 'recording';
    mockRecorderState.elapsedMs = 7000;
  });

  it('shows English "Transcribing…" label (not Russian) while STT is pending, then resolves', async () => {
    const fakeBlob = new Blob(['audio'], { type: 'audio/webm' });
    // Real stop() flips recorder state to 'idle' before resolving, mirror that
    // so that, once transcribing ends, phase falls back to idle (not recording).
    mockStop.mockImplementation(async () => {
      mockRecorderState.state = 'idle';
      return fakeBlob;
    });

    // Deferred fetch promise so we can observe the transcribing state.
    let resolveFetch!: (v: unknown) => void;
    const fetchPromise = new Promise((r) => { resolveFetch = r; });
    global.fetch = vi.fn().mockReturnValue(fetchPromise) as any;

    const onTranscript = vi.fn();
    const onActiveChange = vi.fn();
    render(
      <VoiceRecorderButton onTranscript={onTranscript} onActiveChange={onActiveChange} />,
    );

    fireEvent.click(screen.getByRole('button', { name: /send voice/i }));

    // Transcribing view should show English label while fetch is pending.
    await waitFor(() => expect(screen.getByText(/Transcribing/i)).toBeInTheDocument());
    // Must NOT show Russian label
    expect(screen.queryByText(/Расшифровываю/i)).not.toBeInTheDocument();
    // Still active during transcription.
    expect(onActiveChange).toHaveBeenLastCalledWith(true);

    // Resolve the STT round-trip.
    resolveFetch({ ok: true, json: () => Promise.resolve({ text: 'hello', lang: 'en' }) });

    await waitFor(() => expect(onTranscript).toHaveBeenCalledWith('hello'));
    // Returns to idle → inactive.
    await waitFor(() => expect(onActiveChange).toHaveBeenLastCalledWith(false));
  });
});
