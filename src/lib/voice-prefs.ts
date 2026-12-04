export interface VoicePrefs {
  enabled: boolean; voice: string; autoplay: boolean; reviewBeforeSend: boolean; defaultSpeed: number;
}
const KEY = 'imperal:voice:prefs:v2';
const DEFAULTS: VoicePrefs = { enabled: false, voice: 'coral', autoplay: true, reviewBeforeSend: false, defaultSpeed: 1.2 };

export function loadVoicePrefs(): VoicePrefs {
  if (typeof window === 'undefined') return DEFAULTS;
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return DEFAULTS; }
}
export function saveVoicePrefs(p: VoicePrefs): void {
  if (typeof window !== 'undefined') localStorage.setItem(KEY, JSON.stringify(p));
}
