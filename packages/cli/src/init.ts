import { chmodSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import {
  AUTHKEY_CONSOLE_URL,
  ENV_FILE_TEMPLATE,
  KEY_GUIDE_URL,
  USER_CONFIG_DIR,
  USER_ENV_PATH,
} from '@ncp-doctor/core';

export interface InitIo {
  stdout: (text: string) => void;
  cwd?: string;
  home?: string;
}

export interface InitResult {
  envPath: string;
  created: boolean;
  examplePath: string;
}

export function cursorMcpConfig(envPath: string) {
  return {
    mcpServers: {
      'ncp-doctor': {
        command: 'npx',
        args: ['-y', 'ncp-doctor-mcp'],
        envFile: envPath,
      },
    },
  };
}

export function claudeDesktopConfig(envPath: string) {
  return {
    mcpServers: {
      'ncp-doctor': {
        command: 'npx',
        args: ['-y', 'ncp-doctor-mcp'],
        env: {
          // Claude Desktop has no envFile. Keep the keys in ~/.ncp-doctor/.env
          // and paste them here only if you must — prefer the Cursor envFile path.
          NCP_ACCESS_KEY: '',
          NCP_SECRET_KEY: '',
          NCP_REGION: 'KR',
        },
      },
    },
  };
}

export function claudeDesktopConfigPath(home = homedir()): string {
  if (process.platform === 'darwin') return join(home, 'Library/Application Support/Claude/claude_desktop_config.json');
  if (process.platform === 'win32') return join(home, 'AppData/Roaming/Claude/claude_desktop_config.json');
  return join(home, '.config/Claude/claude_desktop_config.json');
}

export function runInit(io: InitIo, options: { force?: boolean } = {}): InitResult {
  const cwd = io.cwd ?? process.cwd();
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
  writeFileSync(examplePath, ENV_FILE_TEMPLATE, 'utf8');

  const cursorJson = JSON.stringify(cursorMcpConfig(envPath), null, 2);
  const claudePath = claudeDesktopConfigPath(io.home);

  io.stdout(`ncp-doctor 설정

1) 키 파일: ${envPath}
   ${created ? '새로 만들었습니다.' : '이미 있습니다. (--force 로 덮어씀)'}
   NCP_ACCESS_KEY / NCP_SECRET_KEY 를 넣고 저장하세요.
   가이드: ${KEY_GUIDE_URL}
   콘솔: ${AUTHKEY_CONSOLE_URL}

2) 확인
   ncp-doctor audit --mock
   ncp-doctor audit

3) Cursor  (~/.cursor/mcp.json 또는 .cursor/mcp.json)

${cursorJson}

4) Claude Desktop  (${claudePath})
   Desktop은 envFile이 없습니다. 가능하면 Cursor를 쓰거나, MCPB를 설치하세요.
   키를 JSON에 넣어야 한다면 그 파일을 git에 올리지 마세요.

프로젝트용 예시는 ${examplePath} 에 복사해 두었습니다.
`);

  return { envPath, created, examplePath };
}
