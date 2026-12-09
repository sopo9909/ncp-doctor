import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { clearRegisteredSecrets, KEY_GUIDE_URL } from '@ncp-doctor/core';
import { mergeCursorMcpJson } from '../src/init.js';
import { run } from '../src/run.js';

const mcpDist = fileURLToPath(new URL('../../mcp/dist/index.js', import.meta.url));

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

describe('mergeCursorMcpJson', () => {
  it('creates a fresh document', () => {
    const merged = mergeCursorMcpJson(undefined, { command: 'node', args: ['/tmp/mcp.js'] });
    expect(merged).toEqual({
      json: `${JSON.stringify({ mcpServers: { 'ncp-doctor': { command: 'node', args: ['/tmp/mcp.js'] } } }, null, 2)}\n`,
    });
  });

  it('keeps other servers', () => {
    const merged = mergeCursorMcpJson(
      JSON.stringify({ mcpServers: { other: { command: 'echo' } } }),
      { command: 'node', args: ['x'] },
    );
    expect('json' in merged).toBe(true);
    if (!('json' in merged)) return;
    expect(JSON.parse(merged.json)).toEqual({
      mcpServers: {
        other: { command: 'echo' },
        'ncp-doctor': { command: 'node', args: ['x'] },
      },
    });
  });

  it('rejects invalid JSON', () => {
    expect(mergeCursorMcpJson('{not-json')).toEqual({ error: 'mcp.json JSON을 해석하지 못했습니다.' });
    expect(mergeCursorMcpJson('[]')).toEqual({ error: 'mcp.json 최상위가 객체가 아닙니다.' });
  });
});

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
    const envText = readFileSync(envPath, 'utf8');
    expect(envText).toContain('NCP_ACCESS_KEY=');
    expect(envText).toContain('# ncp-doctor — 이 파일을 git에 커밋하지 마세요.');
    expect(envText).toContain('서브 계정');
    expect(envText).not.toContain('마이페이지 → 인증키 관리');
    expect(readFileSync(join(cwd, '.env.example'), 'utf8')).toContain('NCP_SECRET_KEY=');
    expect(stdout).toContain(envPath);
    expect(stdout).toContain(KEY_GUIDE_URL);
    expect(stdout).toContain('"command": "node"');
    expect(stdout).toContain(mcpDist);
    expect(stdout).not.toContain('envFile');
    expect(stdout).not.toContain('npx');
    expect(stdout).not.toContain('-y');
    expect(stdout).not.toContain('ncp-doctor-mcp');
    expect(stdout).not.toMatch(/NCP_ACCESS_KEY=\S+/);
    expect(stdout).not.toContain('"NCP_ACCESS_KEY"');
    expect(stdout).toContain('MCP 프로세스가');
    expect(stdout).not.toContain('자동으로 읽지 않습니다');
    const cursorPath = join(home, '.cursor', 'mcp.json');
    const cursorText = readFileSync(cursorPath, 'utf8');
    expect(JSON.parse(cursorText).mcpServers['ncp-doctor'].args).toContain(mcpDist);
    expect(cursorText).not.toContain('NCP_ACCESS_KEY');
    expect(stdout).toContain(cursorPath);
  });

  it('merges ncp-doctor into an existing Cursor mcp.json without dropping other servers', async () => {
    const home = mkdtempSync(join(tmpdir(), 'nd-home-'));
    const cwd = mkdtempSync(join(tmpdir(), 'nd-cwd-'));
    const cursorDir = join(home, '.cursor');
    mkdirSync(cursorDir, { recursive: true });
    const cursorPath = join(cursorDir, 'mcp.json');
    writeFileSync(cursorPath, `${JSON.stringify({ mcpServers: { other: { command: 'echo' } } }, null, 2)}\n`);
    const { code, stdout } = await cli(['init'], home, cwd);
    expect(code).toBe(0);
    const parsed = JSON.parse(readFileSync(cursorPath, 'utf8')) as {
      mcpServers: Record<string, { command: string }>;
    };
    expect(parsed.mcpServers.other).toEqual({ command: 'echo' });
    expect(parsed.mcpServers['ncp-doctor']?.command).toBe('node');
    expect(stdout).toContain('다른 MCP 서버는 유지');
  });

  it('does not overwrite an invalid Cursor mcp.json', async () => {
    const home = mkdtempSync(join(tmpdir(), 'nd-home-'));
    const cwd = mkdtempSync(join(tmpdir(), 'nd-cwd-'));
    mkdirSync(join(home, '.cursor'), { recursive: true });
    const cursorPath = join(home, '.cursor', 'mcp.json');
    writeFileSync(cursorPath, '{not-json');
    const { code, stdout } = await cli(['init'], home, cwd);
    expect(code).toBe(0);
    expect(readFileSync(cursorPath, 'utf8')).toBe('{not-json');
    expect(stdout).toContain('덮어쓰지 않았습니다');
  });

  it('does not overwrite a foreign cwd .env.example', async () => {
    const home = mkdtempSync(join(tmpdir(), 'nd-home-'));
    const cwd = mkdtempSync(join(tmpdir(), 'nd-cwd-'));
    const foreign = 'DATABASE_URL=postgres://local\n# app config — not ncp\n';
    writeFileSync(join(cwd, '.env.example'), foreign);
    const { code } = await cli(['init'], home, cwd);
    expect(code).toBe(0);
    expect(readFileSync(join(cwd, '.env.example'), 'utf8')).toBe(foreign);
  });

  it('does not overwrite a foreign .env.example even with --force', async () => {
    const home = mkdtempSync(join(tmpdir(), 'nd-home-'));
    const cwd = mkdtempSync(join(tmpdir(), 'nd-cwd-'));
    const foreign = 'UNRELATED=1\n';
    writeFileSync(join(cwd, '.env.example'), foreign);
    const { code } = await cli(['init', '--force'], home, cwd);
    expect(code).toBe(0);
    expect(readFileSync(join(cwd, '.env.example'), 'utf8')).toBe(foreign);
  });
});
