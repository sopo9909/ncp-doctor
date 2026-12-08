import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const USER_CONFIG_DIR = join(homedir(), '.ncp-doctor');
export const USER_ENV_PATH = join(USER_CONFIG_DIR, '.env');

export function parseEnvFile(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
      (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
    ) {
      value = value.slice(1, -1);
    }
    out[key] = value;
  }
  return out;
}

/**
 * Loads `~/.ncp-doctor/.env` then `./.env`. Already-set (non-empty) env vars win,
 * so CI secrets and shell exports are never overwritten. Returns the files that existed.
 */
export function loadEnvFiles(env: Record<string, string | undefined> = process.env, cwd = process.cwd()): string[] {
  const loaded: string[] = [];
  for (const file of [USER_ENV_PATH, join(cwd, '.env')]) {
    if (!existsSync(file)) continue;
    const parsed = parseEnvFile(readFileSync(file, 'utf8'));
    for (const [key, value] of Object.entries(parsed)) {
      if (env[key] === undefined || env[key] === '') env[key] = value;
    }
    loaded.push(file);
  }
  return loaded;
}

export const ENV_FILE_TEMPLATE = `# ncp-doctor — 이 파일을 git에 커밋하지 마세요.
# 키 발급: NCP 콘솔 → 마이페이지 → 인증키 관리
# 권장: Sub Account의 읽기 전용 Access Key
# 가이드: https://guide.ncloud-docs.com/docs/identity-access-login-subaccount

NCP_ACCESS_KEY=
NCP_SECRET_KEY=
NCP_REGION=KR
`;
