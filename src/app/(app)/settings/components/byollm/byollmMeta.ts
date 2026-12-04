export type ByollmProviderId =
  | 'openrouter'
  | 'anthropic'
  | 'openai'
  | 'google'
  | 'groq'
  | 'qwen'
  | 'kimi'
  | 'zhipu'
  | 'openai_compatible';

export type ReasoningEffort = 'auto' | 'off' | 'low' | 'medium' | 'high';
export type FallbackMode = 'platform' | 'error';
export type AnswerCheckerMode = 'platform' | 'custom';
export type ByollmSlotKey = 'main_model' | 'fast_model' | 'reasoning_model' | 'answer_checker';

export interface ByollmProviderState {
  has_key: boolean;
  key_hint?: string;
  auth_mode?: 'oauth_pkce' | 'api_key' | string;
  base_url?: string;
  verified_at?: string;
  models_count?: number;
}

export interface ByollmModelSlot {
  provider: string;
  model: string;
  reasoning_effort: ReasoningEffort;
}

export interface ByollmAnswerCheckerSlot {
  mode: AnswerCheckerMode;
  provider: string;
  model: string;
  reasoning_effort: ReasoningEffort;
  verified_structured_output?: boolean;
}

export interface ByollmModelsMap {
  main_model: ByollmModelSlot;
  fast_model: ByollmModelSlot;
  reasoning_model: ByollmModelSlot;
  answer_checker: ByollmAnswerCheckerSlot;
}

export interface ByollmConfig {
  schema_version?: number;
  enabled: boolean;
  fallback_mode: FallbackMode;
  providers: Record<string, ByollmProviderState>;
  models: ByollmModelsMap;
  updated_at?: string;
}

export interface ByollmCatalogModel {
  id: string;
  name: string;
  provider: string;
  context_length?: number;
  supports_tools?: boolean;
  supports_structured_output?: boolean;
  supports_reasoning?: boolean;
  prompt_per_1m?: number | null;
  completion_per_1m?: number | null;
  recommended_slots?: string[];
}

export interface ByollmModelsResponse {
  models: ByollmCatalogModel[];
  fetched_at?: string;
  source?: string;
  stale?: boolean;
  errors?: Record<string, string>;
}

export interface ByollmTestResponse {
  ok: boolean;
  provider?: string;
  stage?: string;
  latency_ms?: number;
  models_count?: number;
  sample_models?: string[];
  structured_output_ok?: boolean | null;
  error_code?: string;
  message?: string;
  hint?: string;
}

export interface ByollmUsageStats {
  total_actions: number;
  byollm_actions: number;
  platform_actions: number;
  tokens_in: number;
  tokens_out: number;
  month: string;
}

export interface ProviderMeta {
  id: ByollmProviderId;
  name: string;
  shortLabel: string;
  monogram: string;
  accent: string;
  bgTint: string;
  tagline: string;
  supportsOAuth?: boolean;
  requiresBaseUrl?: boolean;
  keyPrefixHint: string;
  keyPlaceholder: string;
  docsUrl: string;
}

export const BYOLLM_PROVIDERS: ProviderMeta[] = [
  {
    id: 'openrouter',
    name: 'OpenRouter',
    shortLabel: 'OpenRouter',
    monogram: 'OR',
    accent: '#6366F1',
    bgTint: 'rgba(99, 102, 241, 0.14)',
    tagline: 'One-click OAuth & 200+ compatible models',
    supportsOAuth: true,
    keyPrefixHint: 'sk-or-v1-...',
    keyPlaceholder: 'sk-or-v1-...',
    docsUrl: 'https://openrouter.ai/keys',
  },
  {
    id: 'anthropic',
    name: 'Anthropic',
    shortLabel: 'Anthropic',
    monogram: 'AN',
    accent: '#D97757',
    bgTint: 'rgba(217, 119, 87, 0.14)',
    tagline: 'Claude 4 & Sonnet / Opus models',
    keyPrefixHint: 'sk-ant-...',
    keyPlaceholder: 'sk-ant-api03-...',
    docsUrl: 'https://console.anthropic.com/settings/keys',
  },
  {
    id: 'openai',
    name: 'OpenAI',
    shortLabel: 'OpenAI',
    monogram: 'OA',
    accent: '#10A37F',
    bgTint: 'rgba(16, 163, 127, 0.14)',
    tagline: 'GPT-4o, GPT-4.1 & o-series reasoning',
    keyPrefixHint: 'sk-...',
    keyPlaceholder: 'sk-proj-...',
    docsUrl: 'https://platform.openai.com/api-keys',
  },
  {
    id: 'google',
    name: 'Google Gemini',
    shortLabel: 'Gemini',
    monogram: 'GM',
    accent: '#4285F4',
    bgTint: 'rgba(66, 133, 244, 0.14)',
    tagline: 'Gemini 2.5 Pro & Flash with large context',
    keyPrefixHint: 'AIza...',
    keyPlaceholder: 'AIzaSy...',
    docsUrl: 'https://aistudio.google.com/app/apikey',
  },
  {
    id: 'groq',
    name: 'Groq',
    shortLabel: 'Groq',
    monogram: 'GQ',
    accent: '#F55036',
    bgTint: 'rgba(245, 80, 54, 0.14)',
    tagline: 'Ultra-low-latency Llama & Qwen inference',
    keyPrefixHint: 'gsk_...',
    keyPlaceholder: 'gsk_...',
    docsUrl: 'https://console.groq.com/keys',
  },
  {
    id: 'qwen',
    name: 'Qwen (DashScope)',
    shortLabel: 'Qwen',
    monogram: 'QW',
    accent: '#7C3AED',
    bgTint: 'rgba(124, 58, 237, 0.14)',
    tagline: 'Qwen Max, Plus & Coder models',
    keyPrefixHint: 'sk-...',
    keyPlaceholder: 'sk-...',
    docsUrl: 'https://dashscope.console.aliyun.com/apiKey',
  },
  {
    id: 'kimi',
    name: 'Kimi (Moonshot)',
    shortLabel: 'Kimi',
    monogram: 'KM',
    accent: '#0EA5E9',
    bgTint: 'rgba(14, 165, 233, 0.14)',
    tagline: 'Long-context Moonshot & Kimi K2 models',
    keyPrefixHint: 'sk-...',
    keyPlaceholder: 'sk-...',
    docsUrl: 'https://platform.moonshot.ai/console/api-keys',
  },
  {
    id: 'zhipu',
    name: 'Zhipu (GLM)',
    shortLabel: 'GLM',
    monogram: 'ZP',
    accent: '#2563EB',
    bgTint: 'rgba(37, 99, 235, 0.14)',
    tagline: 'GLM-4.5 & GLM-4.5 Air models',
    keyPrefixHint: 'id.secret',
    keyPlaceholder: 'Paste your Zhipu API key',
    docsUrl: 'https://open.bigmodel.cn/usercenter/apikeys',
  },
  {
    id: 'openai_compatible',
    name: 'Custom Endpoint',
    shortLabel: 'Custom',
    monogram: 'API',
    accent: '#64748B',
    bgTint: 'rgba(100, 116, 139, 0.16)',
    tagline: 'Any HTTPS OpenAI-compatible API endpoint',
    requiresBaseUrl: true,
    keyPrefixHint: 'Bearer API key',
    keyPlaceholder: 'Paste endpoint API key',
    docsUrl: '',
  },
];

export const PROVIDER_BY_ID: Record<ByollmProviderId, ProviderMeta> = Object.fromEntries(
  BYOLLM_PROVIDERS.map((p) => [p.id, p]),
) as Record<ByollmProviderId, ProviderMeta>;

export const REASONING_EFFORT_OPTIONS: { value: ReasoningEffort; label: string; hint: string }[] = [
  { value: 'auto', label: 'Auto', hint: 'Balanced depth for each task' },
  { value: 'off', label: 'Off', hint: 'Fastest direct responses' },
  { value: 'low', label: 'Low', hint: 'Brief reasoning pass' },
  { value: 'medium', label: 'Medium', hint: 'Standard analytical depth' },
  { value: 'high', label: 'High', hint: 'Deep reasoning for hard tasks' },
];

export const SLOT_DEFINITIONS: {
  key: ByollmSlotKey;
  title: string;
  description: string;
  minContextHint: string;
  requiresStructured?: boolean;
}[] = [
  {
    key: 'main_model',
    title: 'Main model',
    description: 'Primary assistant model for everyday conversation, code, and tool use.',
    minContextHint: 'Tool calling + 32K+ context',
  },
  {
    key: 'fast_model',
    title: 'Fast model',
    description: 'Low-latency model for quick classification, summaries, and light steps.',
    minContextHint: 'Tool calling + fast response',
  },
  {
    key: 'reasoning_model',
    title: 'Reasoning model',
    description: 'High-capability model for complex planning, debugging, and architecture.',
    minContextHint: 'Tool calling + 64K+ context',
  },
  {
    key: 'answer_checker',
    title: 'Answer checker',
    description: 'Optional quality check on outputs. Platform default is recommended.',
    minContextHint: 'Strict structured JSON output required',
    requiresStructured: true,
  },
];

export function defaultByollmConfig(): ByollmConfig {
  return {
    schema_version: 3,
    enabled: false,
    fallback_mode: 'platform',
    providers: {},
    models: {
      main_model: { provider: '', model: '', reasoning_effort: 'auto' },
      fast_model: { provider: '', model: '', reasoning_effort: 'auto' },
      reasoning_model: { provider: '', model: '', reasoning_effort: 'auto' },
      answer_checker: {
        mode: 'platform',
        provider: '',
        model: '',
        reasoning_effort: 'auto',
        verified_structured_output: false,
      },
    },
  };
}

export function normalizeByollmConfig(raw: Partial<ByollmConfig> | null | undefined): ByollmConfig {
  const base = defaultByollmConfig();
  if (!raw || typeof raw !== 'object') return base;

  const fallback_mode: FallbackMode = raw.fallback_mode === 'error' ? 'error' : 'platform';
  const providers: Record<string, ByollmProviderState> = {};
  if (raw.providers && typeof raw.providers === 'object') {
    for (const [k, v] of Object.entries(raw.providers)) {
      if (v && typeof v === 'object') {
        providers[k] = {
          has_key: Boolean(v.has_key),
          key_hint: typeof v.key_hint === 'string' ? v.key_hint : undefined,
          auth_mode: typeof v.auth_mode === 'string' ? v.auth_mode : undefined,
          base_url: typeof v.base_url === 'string' ? v.base_url : undefined,
          verified_at: typeof v.verified_at === 'string' ? v.verified_at : undefined,
          models_count: typeof v.models_count === 'number' ? v.models_count : undefined,
        };
      }
    }
  }

  const rawModels = raw.models && typeof raw.models === 'object' ? raw.models : ({} as Partial<ByollmModelsMap>);
  const normSlot = (s: Partial<ByollmModelSlot> | undefined): ByollmModelSlot => ({
    provider: typeof s?.provider === 'string' ? s.provider : '',
    model: typeof s?.model === 'string' ? s.model : '',
    reasoning_effort: (['auto', 'off', 'low', 'medium', 'high'].includes(String(s?.reasoning_effort))
      ? s?.reasoning_effort
      : 'auto') as ReasoningEffort,
  });

  const ac = rawModels.answer_checker;
  const answer_checker: ByollmAnswerCheckerSlot = {
    mode: ac?.mode === 'custom' ? 'custom' : 'platform',
    provider: typeof ac?.provider === 'string' ? ac.provider : '',
    model: typeof ac?.model === 'string' ? ac.model : '',
    reasoning_effort: (['auto', 'off', 'low', 'medium', 'high'].includes(String(ac?.reasoning_effort))
      ? ac?.reasoning_effort
      : 'auto') as ReasoningEffort,
    verified_structured_output: Boolean(ac?.verified_structured_output),
  };

  return {
    schema_version: typeof raw.schema_version === 'number' ? raw.schema_version : 3,
    enabled: Boolean(raw.enabled),
    fallback_mode,
    providers,
    models: {
      main_model: normSlot(rawModels.main_model),
      fast_model: normSlot(rawModels.fast_model),
      reasoning_model: normSlot(rawModels.reasoning_model),
      answer_checker,
    },
    updated_at: typeof raw.updated_at === 'string' ? raw.updated_at : undefined,
  };
}

export function sanitizeApiKeyInput(raw: string): string {
  const trimmed = raw.trim();
  if (/^bearer\s+/i.test(trimmed)) {
    return trimmed.replace(/^bearer\s+/i, '').trim();
  }
  return trimmed;
}

export function validateKeyFormat(
  provider: ByollmProviderId,
  rawKey: string,
): { ok: true; sanitized: string } | { ok: false; error: string } {
  const sanitized = sanitizeApiKeyInput(rawKey);
  if (!sanitized) {
    return { ok: false, error: 'Please paste an API key.' };
  }
  if (sanitized.length < 10) {
    return { ok: false, error: 'API key looks too short.' };
  }
  if (/\s/.test(sanitized)) {
    return { ok: false, error: 'API key must not contain spaces or line breaks.' };
  }
  if (provider === 'openrouter' && !sanitized.startsWith('sk-or-')) {
    return { ok: false, error: 'OpenRouter keys normally start with sk-or-v1-...' };
  }
  if (provider === 'anthropic' && !sanitized.startsWith('sk-ant-')) {
    return { ok: false, error: 'Anthropic keys start with sk-ant-...' };
  }
  if (provider === 'openai' && !sanitized.startsWith('sk-')) {
    return { ok: false, error: 'OpenAI keys start with sk-...' };
  }
  if (provider === 'google' && !sanitized.startsWith('AIza')) {
    return { ok: false, error: 'Google Gemini API keys start with AIza...' };
  }
  if (provider === 'groq' && !sanitized.startsWith('gsk_')) {
    return { ok: false, error: 'Groq API keys start with gsk_...' };
  }
  return { ok: true, sanitized };
}

const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /\.local$/i,
  /\.internal$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^100\.(6[4-9]|[7-9]\d|1[0-1]\d|12[0-7])\./,
  /^0\./,
  /^\[?::1\]?$/,
  /^\[?fe80:/i,
  /^\[?fc[0-9a-f]{2}:/i,
  /^\[?fd[0-9a-f]{2}:/i,
];

export function validateCustomEndpointUrl(
  rawUrl: string,
): { ok: true; normalized: string } | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, error: 'Base URL is required for custom endpoints.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Enter a valid HTTPS URL (for example https://api.example.com/v1).' };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'Custom cloud endpoints must use HTTPS.' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Do not embed credentials inside the URL.' };
  }
  const host = parsed.hostname.toLowerCase();
  if (!host || PRIVATE_HOST_PATTERNS.some((re) => re.test(host))) {
    return {
      ok: false,
      error: 'Private, loopback, and internal network addresses are blocked for cloud endpoints.',
    };
  }
  return { ok: true, normalized: parsed.toString().replace(/\/+$/, '') };
}

export function formatContextLength(ctx?: number): string {
  if (!ctx || ctx <= 0) return '';
  if (ctx >= 1_000_000) return `${(ctx / 1_000_000).toFixed(ctx % 1_000_000 === 0 ? 0 : 1)}M`;
  if (ctx >= 1_000) return `${Math.round(ctx / 1_000)}K`;
  return String(ctx);
}

export function formatPricePer1M(prompt?: number | null, completion?: number | null): string {
  if (prompt == null && completion == null) return '';
  const fmt = (v: number) => (v === 0 ? 'Free' : v < 0.01 ? '<$0.01' : `$${v.toFixed(2)}`);
  if (prompt === 0 && (completion === 0 || completion == null)) return 'Free';
  if (prompt != null && completion != null) return `${fmt(prompt)} / ${fmt(completion)} per 1M`;
  if (prompt != null) return `${fmt(prompt)} in / 1M`;
  return '';
}

export function describeTestError(res: ByollmTestResponse): string {
  if (res.message) return res.message;
  switch (res.error_code) {
    case 'invalid_key':
      return 'The provider rejected this API key.';
    case 'insufficient_credits':
      return 'Provider account has insufficient balance or quota.';
    case 'rate_limited':
      return 'Provider rate limit reached. Try again shortly.';
    case 'model_not_found':
      return 'Selected model is not available for this API key.';
    case 'structured_output_unsupported':
      return 'This model does not support strict structured JSON output required for Answer checker.';
    case 'ssrf_blocked':
      return 'This endpoint URL is blocked by network security rules.';
    case 'timeout':
      return 'Provider did not respond in time.';
    default:
      return 'Connection check failed.';
  }
}
