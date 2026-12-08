import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { clearRegisteredSecrets } from '@ncp-doctor/core';
import { run } from '../src/run.js';

async function cli(argv: string[], home: string, cwd: string) {
  let stdout = '';
  let stderr = '';
  const code = await run(argv, {
    env: { NO_COLOR: '1' },
    stdout: (s) => (stdout += s),
    stderr: (s) => (stderr += s),
    home,
    cwd,
  });
  clearRegisteredSecrets();
  return { code, stdout, stderr };
}

describe('ncp-doctor init / welcome', () => {
  it('prints a Korean welcome with no arguments', async () => {
    const { code, stdout } = await cli([], mkdtempSync(join(tmpdir(), 'nd-')), mkdtempSync(join(tmpdir(), 'nd-')));
    expect(code).toBe(0);
    expect(stdout).toContain('ncp-doctor init');
    expect(stdout).toContain('audit --mock');
  });

  it('writes ~/.ncp-doctor/.env and a Cursor mcp.json snippet', async () => {
    const home = mkdtempSync(join(tmpdir(), 'nd-home-'));
    const cwd = mkdtempSync(join(tmpdir(), 'nd-cwd-'));
    const { code, stdout } = await cli(['init'], home, cwd);
    expect(code).toBe(0);
    const envPath = join(home, '.ncp-doctor', '.env');
    expect(readFileSync(envPath, 'utf8')).toContain('NCP_ACCESS_KEY=');
    expect(readFileSync(join(cwd, '.env.example'), 'utf8')).toContain('NCP_SECRET_KEY=');
    expect(stdout).toContain(envPath);
    expect(stdout).toContain('envFile');
    expect(stdout).not.toMatch(/NCP_ACCESS_KEY=\S+/);
  });
});
