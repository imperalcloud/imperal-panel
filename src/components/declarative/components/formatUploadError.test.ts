import { describe, it, expect } from 'vitest';
import { formatUploadError } from './formatUploadError';

// Shapes captured LIVE from the Sharelock Cases API on 2026-06-13. Each MUST
// reduce to a non-empty string, rendering any of these objects directly is
// what threw React #31 and crashed the panel during a 56-file bulk upload.
describe('formatUploadError', () => {
  const expectString = (v: unknown) => {
    expect(typeof v).toBe('string');
    expect((v as string).length).toBeGreaterThan(0);
  };

  it('flattens a Pydantic "no filename" array (value_error) to a string', () => {
    const body = {
      detail: [{
        type: 'value_error',
        loc: ['body', 'file'],
        msg: "Value error, Expected UploadFile, received: <class 'str'>",
        input: 'data',
        ctx: { error: {} },
      }],
    };
    const out = formatUploadError(body, 422);
    expectString(out);
    expect(out).toContain('Expected UploadFile');
    expect(out).toContain('body.file');
  });

  it('flattens a Pydantic "missing field" array to a string', () => {
    const body = { detail: [{ type: 'missing', loc: ['body', 'file'], msg: 'Field required', input: null }] };
    const out = formatUploadError(body, 422);
    expectString(out);
    expect(out).toContain('Field required');
  });

  it('passes through a string detail', () => {
    expect(formatUploadError({ detail: 'File has no usable name' }, 422)).toBe('File has no usable name');
  });

  it('prefers a flat error field', () => {
    expect(formatUploadError({ error: 'Upload transport failed' }, 502)).toBe('Upload transport failed');
  });

  it('handles a bare string body', () => {
    expect(formatUploadError('Bad Gateway', 502)).toBe('Bad Gateway');
  });

  it('falls back to HTTP <status> for null / empty / unknown', () => {
    expect(formatUploadError(null, 500)).toBe('HTTP 500');
    expect(formatUploadError({}, 500)).toBe('HTTP 500');
    expect(formatUploadError({ detail: [] }, 500)).toBe('HTTP 500');
    expect(formatUploadError({ detail: [{ no_msg: true }] }, 500)).toBe('HTTP 500');
  });

  it('NEVER returns a non-string for a multi-error array', () => {
    const body = { detail: [
      { type: 'missing', loc: ['header', 'x-api-key'], msg: 'Field required', input: null },
      { type: 'value_error', loc: ['body', 'file'], msg: 'Expected UploadFile', input: 'x' },
    ] };
    const out = formatUploadError(body, 422);
    expectString(out);
    expect(out).toContain(';');
  });
});
