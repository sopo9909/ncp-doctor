import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadEnvFiles, parseEnvFile } from '../src/env-files.js';

describe('parseEnvFile', () => {
  it('parses quotes, skips comments, and ignores blank lines', () => {
    expect(
      parseEnvFile(`
# comment
NCP_ACCESS_KEY="abc"
NCP_SECRET_KEY='def'
NCP_REGION=KR
`),
    ).toEqual({ NCP_ACCESS_KEY: 'abc', NCP_SECRET_KEY: 'def', NCP_REGION: 'KR' });
  });
});

describe('loadEnvFiles', () => {
  it('fills empty env from a cwd .env without overwriting existing values', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ncp-doctor-env-'));
    writeFileSync(join(dir, '.env'), 'NCP_ACCESS_KEY=from-file\nNCP_SECRET_KEY=file-secret\nNCP_REGION=SGN\n');
    const env: Record<string, string | undefined> = { NCP_ACCESS_KEY: 'already-set', NCP_SECRET_KEY: '' };
    loadEnvFiles(env, dir);
    expect(env.NCP_ACCESS_KEY).toBe('already-set');
    expect(env.NCP_SECRET_KEY).toBe('file-secret');
    expect(env.NCP_REGION).toBe('SGN');
  });
});
