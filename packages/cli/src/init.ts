import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ENV_FILE_TEMPLATE, KEY_GUIDE_URL, USER_CONFIG_DIR } from '@ncp-doctor/core';

const MCP_SERVER_ENTRY = fileURLToPath(new URL('../../mcp/dist/index.js', import.meta.url));

export interface InitIo {
  stdout: (text: string) => void;
  cwd?: string;
  home?: string;
}

export interface InitResult {
  envPath: string;
  created: boolean;
  examplePath: string;
  cursorMcpPath: string;
  cursorMcpWritten: boolean;
}

export function cursorMcpServerEntry() {
  return {
    command: 'node',
    args: [MCP_SERVER_ENTRY],
  };
}

export function cursorMcpConfig() {
  return {
    mcpServers: {
      'ncp-doctor': cursorMcpServerEntry(),
    },
  };
}

export function claudeDesktopConfig() {
  return cursorMcpConfig();
}

export function claudeDesktopConfigPath(home = homedir()): string {
  if (process.platform === 'darwin') return join(home, 'Library/Application Support/Claude/claude_desktop_config.json');
  if (process.platform === 'win32') return join(home, 'AppData/Roaming/Claude/claude_desktop_config.json');
  return join(home, '.config/Claude/claude_desktop_config.json');
}

export function cursorMcpConfigPath(home = homedir()): string {
  return join(home, '.cursor', 'mcp.json');
}

function writeEnvExampleIfOurs(examplePath: string): boolean {
  if (existsSync(examplePath)) {
    const existing = readFileSync(examplePath, 'utf8');
    if (!existing.includes('# ncp-doctor')) return false;
  }
  writeFileSync(examplePath, ENV_FILE_TEMPLATE, 'utf8');
  return true;
}

/** Merge ncp-doctor into an existing Cursor mcp.json. Never clobbers other servers or invalid JSON. */
export function mergeCursorMcpJson(existingText: string | undefined, entry = cursorMcpServerEntry()): { json: string } | { error: string } {
  let root: Record<string, unknown> = {};
  if (existingText !== undefined && existingText.trim() !== '') {
    try {
      const parsed: unknown = JSON.parse(existingText);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { error: 'mcp.json 최상위가 객체가 아닙니다.' };
      }
      root = parsed as Record<string, unknown>;
    } catch {
      return { error: 'mcp.json JSON을 해석하지 못했습니다.' };
    }
  }
  const prev = root.mcpServers;
  const servers =
    prev && typeof prev === 'object' && !Array.isArray(prev) ? { ...(prev as Record<string, unknown>) } : {};
  servers['ncp-doctor'] = entry;
  root.mcpServers = servers;
  return { json: `${JSON.stringify(root, null, 2)}\n` };
}

function writeCursorMcpConfig(path: string): { written: boolean; error?: string } {
  const existing = existsSync(path) ? readFileSync(path, 'utf8') : undefined;
  const merged = mergeCursorMcpJson(existing);
  if ('error' in merged) return { written: false, error: merged.error };
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  writeFileSync(path, merged.json, { encoding: 'utf8', mode: 0o600 });
  try {
    chmodSync(path, 0o600);
  } catch {
    /* windows */
  }
  return { written: true };
}

export function runInit(io: InitIo, options: { force?: boolean } = {}): InitResult {
  const cwd = io.cwd ?? process.cwd();
  const home = io.home ?? homedir();
  const configDir = io.home ? join(io.home, '.ncp-doctor') : USER_CONFIG_DIR;
  const envPath = join(configDir, '.env');
  mkdirSync(configDir, { recursive: true, mode: 0o700 });

  const created = options.force || !existsSync(envPath);
  if (created) {
    writeFileSync(envPath, ENV_FILE_TEMPLATE, { encoding: 'utf8', mode: 0o600 });
    try {
      chmodSync(envPath, 0o600);
    } catch {
      /* windows */
    }
  }

  const examplePath = join(cwd, '.env.example');
  const wroteExample = writeEnvExampleIfOurs(examplePath);

  const cursorMcpPath = cursorMcpConfigPath(home);
  const cursorWrite = writeCursorMcpConfig(cursorMcpPath);
  const cursorJson = JSON.stringify(cursorMcpConfig(), null, 2);
  const claudePath = claudeDesktopConfigPath(home);
  const exampleNote = wroteExample
    ? `프로젝트용 예시는 ${examplePath} 에 복사해 두었습니다.`
    : `이미 다른 .env.example이 있어 ${examplePath} 는 덮어쓰지 않았습니다.`;
  const cursorNote = cursorWrite.written
    ? `Cursor 설정: ${cursorMcpPath} 에 ncp-doctor를 넣었습니다. (다른 MCP 서버는 유지)`
    : `Cursor 설정: ${cursorMcpPath} 를 덮어쓰지 않았습니다 (${cursorWrite.error}). 아래 JSON을 직접 넣으세요.`;

  io.stdout(`ncp-doctor 설정

1) 키 파일: ${envPath}
   ${created ? '새로 만들었습니다.' : '이미 있습니다. (--force 로 덮어씀)'}
   NCP_ACCESS_KEY / NCP_SECRET_KEY 를 넣고 저장하세요.
   점검 전용 서브 계정의 Access Key만 쓰세요. 메인 계정 키는 쓰지 마세요.
   가이드: ${KEY_GUIDE_URL}

2) 확인
   ncp-doctor audit --mock
   ncp-doctor audit

3) Cursor  (~/.cursor/mcp.json 또는 .cursor/mcp.json)
   ${cursorNote}

${cursorJson}

4) Claude Desktop  (${claudePath})
   Cursor와 같은 JSON입니다. node로 띄운 MCP 프로세스가 ~/.ncp-doctor/.env를 읽습니다.
   키를 JSON·채팅에 넣지 마세요.

${exampleNote}
`);

  return {
    envPath,
    created,
    examplePath,
    cursorMcpPath,
    cursorMcpWritten: cursorWrite.written,
  };
}
