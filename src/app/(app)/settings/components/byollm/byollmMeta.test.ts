import { describe, expect, it } from 'vitest';
import {
  BYOLLM_PROVIDERS,
  defaultByollmConfig,
  describeTestError,
  formatContextLength,
  formatPricePer1M,
  normalizeByollmConfig,
  sanitizeApiKeyInput,
  validateCustomEndpointUrl,
  validateKeyFormat,
} from './byollmMeta';

describe('Panel BYOLLM v3 metadata & Stage-1 validation', () => {
  it('registers all 9 cloud providers with OpenRouter first and Groq included', () => {
    expect(BYOLLM_PROVIDERS.map((p) => p.id)).toEqual([
      'openrouter',
      'anthropic',
      'openai',
      'google',
      'groq',
      'qwen',
      'kimi',
      'zhipu',
      'openai_compatible',
    ]);
  });

  it('defaults fallback_mode to platform and answer_checker to platform', () => {
    const cfg = defaultByollmConfig();
    expect(cfg.enabled).toBe(false);
    expect(cfg.fallback_mode).toBe('platform');
    expect(cfg.models.answer_checker.mode).toBe('platform');
    expect(cfg.models.reasoning_model.reasoning_effort).toBe('auto');
  });

  it('normalizes partial payloads cleanly without dropping platform fallback default', () => {
    const normalized = normalizeByollmConfig({
      enabled: true,
      providers: { groq: { has_key: true, auth_mode: 'api_key' } },
      models: {
        main_model: { provider: 'groq', model: 'llama-3.3-70b-versatile', reasoning_effort: 'low' },
      } as never,
    });
    expect(normalized.enabled).toBe(true);
    expect(normalized.fallback_mode).toBe('platform');
    expect(normalized.models.main_model.provider).toBe('groq');
    expect(normalized.models.answer_checker.mode).toBe('platform');
  });

  it('strips accidental Bearer prefix and validates provider key formats', () => {
    expect(sanitizeApiKeyInput('  Bearer sk-or-v1-abcdefghij1234567890  ')).toBe(
      'sk-or-v1-abcdefghij1234567890',
    );
    expect(validateKeyFormat('openrouter', 'sk-or-v1-abcdefghij1234567890').ok).toBe(true);
    expect(validateKeyFormat('openrouter', 'wrong-prefix-1234567890').ok).toBe(false);
    expect(validateKeyFormat('groq', 'gsk_1234567890abcdefghij').ok).toBe(true);
    expect(validateKeyFormat('groq', 'sk-ant-1234567890abcdefghij').ok).toBe(false);
    expect(validateKeyFormat('anthropic', 'sk-ant-api03-abcdefghij1234567890').ok).toBe(true);
    expect(validateKeyFormat('openai', 'sk-proj-abcdefghij1234567890').ok).toBe(true);
    expect(validateKeyFormat('google', 'AIzaSyD1234567890abcdefghij').ok).toBe(true);
  });

  it('enforces HTTPS-only and blocks private/loopback/metadata hosts for custom endpoints', () => {
    expect(validateCustomEndpointUrl('https://api.together.xyz/v1').ok).toBe(true);
    expect(validateCustomEndpointUrl('http://api.together.xyz/v1').ok).toBe(false);
    expect(validateCustomEndpointUrl('https://127.0.0.1/v1').ok).toBe(false);
    expect(validateCustomEndpointUrl('https://localhost/v1').ok).toBe(false);
    expect(validateCustomEndpointUrl('https://10.0.0.5/v1').ok).toBe(false);
    expect(validateCustomEndpointUrl(`https://${['192', '168', '1', '2'].join('.')}/v1`).ok).toBe(false);
    expect(validateCustomEndpointUrl('https://169.254.169.254/latest').ok).toBe(false);
    expect(validateCustomEndpointUrl('https://user:pass@api.example.com/v1').ok).toBe(false);
  });

  it('formats context lengths, pricing, and structured test errors', () => {
    expect(formatContextLength(128000)).toBe('128K');
    expect(formatContextLength(1000000)).toBe('1M');
    expect(formatPricePer1M(3, 15)).toBe('$3.00 / $15.00 per 1M');
    expect(describeTestError({ ok: false, error_code: 'invalid_key' })).toContain('rejected');
    expect(describeTestError({ ok: false, error_code: 'structured_output_unsupported' })).toContain('JSON');
  });
});
