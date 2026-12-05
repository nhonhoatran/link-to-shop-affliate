import { describe, expect, it } from 'vitest';
import { redactRuntimeError } from './redact-secrets';

describe('runtime error redaction', () => {
  it('masks well-known credential shapes', () => {
    const text = 'Bearer imp_1234567890abcdef failed; api_key=abc123 u30_import_' + 'x'.repeat(24) + ' sk-ABCDEFGH12345678';
    const redacted = redactRuntimeError(text);
    for (const leaked of ['imp_1234567890abcdef', 'abc123', 'x'.repeat(24), 'ABCDEFGH12345678']) expect(redacted).not.toContain(leaked);
  });
  it('masks exact provider keys of any format, including ones the patterns do not know', () => {
    const key = 'xc.Provider/Key+with=odd~chars';
    const redacted = redactRuntimeError(`401 for key ${key}; retry with ${key}`, [key]);
    expect(redacted).not.toContain(key);
    expect(redacted).toContain('[REDACTED]');
  });
  it('masks the longer secret first when one secret contains another', () => {
    const redacted = redactRuntimeError('value=custom-key-12345678-long', ['custom-key-12345678', 'custom-key-12345678-long']);
    expect(redacted).not.toContain('12345678');
  });
  it('ignores secrets shorter than the minimum so ordinary words are not scrubbed', () => {
    expect(redactRuntimeError('model gpt is busy', ['gpt', ''])).toBe('model gpt is busy');
  });
  it('limits the returned text to 2000 characters', () => {
    expect(redactRuntimeError('a'.repeat(5000))).toHaveLength(2000);
  });
});
