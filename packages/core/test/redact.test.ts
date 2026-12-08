import { inspect } from 'node:util';
import { afterEach, describe, expect, it } from 'vitest';
import {
  Credentials,
  clearRegisteredSecrets,
  loadCredentials,
  MissingCredentialsError,
  redact,
  registerSecret,
  safeErrorMessage,
} from '../src/index.js';

afterEach(() => clearRegisteredSecrets());

describe('redact', () => {
  it('masks registered secrets everywhere in a string', () => {
    registerSecret('SECRET-VALUE-123');
    expect(redact('a SECRET-VALUE-123 b SECRET-VALUE-123')).toBe('a *** b ***');
  });

  it('masks NCP auth header values even when not registered', () => {
    const text = 'x-ncp-iam-access-key: ABCDEF x-ncp-apigw-signature-v2: abc+/= x-ncp-apigw-timestamp: 1';
    const out = redact(text);
    expect(out).not.toContain('ABCDEF');
    expect(out).not.toContain('abc+/=');
  });

  it('ignores very short values to avoid mangling output', () => {
    registerSecret('ab');
    expect(redact('abc')).toBe('abc');
  });

  it('redacts error messages and causes', () => {
    registerSecret('TOPSECRETKEY');
    const err = new Error('failed with TOPSECRETKEY', { cause: new Error('cause TOPSECRETKEY') });
    expect(safeErrorMessage(err)).toBe('failed with *** (cause: cause ***)');
  });
});

describe('Credentials', () => {
  it('reads only NCP_ACCESS_KEY and NCP_SECRET_KEY', () => {
    const creds = loadCredentials({ NCP_ACCESS_KEY: 'AK-1234567890', NCP_SECRET_KEY: 'SK-1234567890' });
    expect(creds.accessKey).toBe('AK-1234567890');
    expect(creds.secretKey).toBe('SK-1234567890');
  });

  it('throws a helpful error when keys are missing', () => {
    expect(() => loadCredentials({})).toThrow(MissingCredentialsError);
    expect(() => loadCredentials({ NCP_ACCESS_KEY: 'AK-1234567890' })).toThrow(/NCP_SECRET_KEY/);
  });

  it('never serializes or inspects key values', () => {
    const creds = new Credentials('AK-1234567890', 'SK-1234567890');
    const dumped = [JSON.stringify(creds), inspect(creds), String(creds), JSON.stringify({ creds })].join('\n');
    expect(dumped).not.toContain('AK-1234567890');
    expect(dumped).not.toContain('SK-1234567890');
    expect(Object.keys(creds)).not.toContain('secretKey');
  });

  it('registers both keys for redaction', () => {
    loadCredentials({ NCP_ACCESS_KEY: 'AK-1234567890', NCP_SECRET_KEY: 'SK-1234567890' });
    expect(redact('AK-1234567890 SK-1234567890')).toBe('*** ***');
  });
});
