import { inspect } from 'node:util';
import { registerSecret } from './redact.js';

export class MissingCredentialsError extends Error {
  constructor(missing: string[]) {
    super(
      `${missing.join(', ')}가 없습니다. \`ncp-doctor init\`으로 ~/.ncp-doctor/.env를 만든 뒤 읽기 전용 서브 계정 키를 넣거나, ` +
        'NCP_ACCESS_KEY / NCP_SECRET_KEY 환경 변수를 설정하세요. 계정 없이 보려면 --mock.',
    );
    this.name = 'MissingCredentialsError';
  }
}

/** Holds the API key pair without ever exposing it through JSON, inspect or string conversion. */
export class Credentials {
  readonly #accessKey: string;
  readonly #secretKey: string;

  constructor(accessKey: string, secretKey: string) {
    this.#accessKey = accessKey;
    this.#secretKey = secretKey;
    registerSecret(accessKey);
    registerSecret(secretKey);
  }

  get accessKey(): string {
    return this.#accessKey;
  }

  get secretKey(): string {
    return this.#secretKey;
  }

  matchesAccessKey(other: string): boolean {
    return other === this.#accessKey;
  }

  toJSON() {
    return { accessKey: '***', secretKey: '***' };
  }

  toString() {
    return '[Credentials ***]';
  }

  [inspect.custom]() {
    return '[Credentials ***]';
  }
}

export function loadCredentials(env: Record<string, string | undefined> = process.env): Credentials {
  const accessKey = env.NCP_ACCESS_KEY?.trim();
  const secretKey = env.NCP_SECRET_KEY?.trim();
  const missing = [!accessKey && 'NCP_ACCESS_KEY', !secretKey && 'NCP_SECRET_KEY'].filter(Boolean) as string[];
  if (missing.length > 0) throw new MissingCredentialsError(missing);
  return new Credentials(accessKey!, secretKey!);
}
