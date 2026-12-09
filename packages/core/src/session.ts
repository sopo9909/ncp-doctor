import { FixtureTransport, loadFixtureMeta, MOCK_FIXTURE_DIR } from './client/fixture-transport.js';
import { SignedHttpTransport } from './client/http-transport.js';
import type { ObjectStorageReader, Transport } from './client/transport.js';
import type { AuditConfig } from './config.js';
import { loadCredentials } from './credentials.js';
import type { Category } from './types.js';

export interface AuditSession {
  transport: Transport;
  region: string;
  now: Date;
  /** Used only to compare against sub-account keys; never rendered. */
  matchesCallerAccessKey(accessKey: string): boolean;
  mock: boolean;
  config?: Partial<AuditConfig>;
  categories?: Category[];
  ruleIds?: string[];
}

export type Env = Record<string, string | undefined>;

export function isMockEnabled(env: Env): boolean {
  return ['1', 'true', 'yes'].includes((env.NCP_DOCTOR_MOCK ?? '').toLowerCase());
}

export function createMockSession(options: { dir?: string } = {}): AuditSession {
  const dir = options.dir ?? MOCK_FIXTURE_DIR;
  const meta = loadFixtureMeta(dir);
  return {
    transport: new FixtureTransport(dir),
    region: meta.region,
    now: new Date(meta.now),
    matchesCallerAccessKey: (k) => k === meta.callerAccessKey,
    mock: true,
  };
}

export interface LiveSessionOptions {
  env?: Env;
  region?: string;
  fetch?: typeof fetch;
  objectStorage?: ObjectStorageReader;
  attempts?: number;
  retryDelayMs?: number;
}

/** Reads keys only from NCP_ACCESS_KEY / NCP_SECRET_KEY. */
export function createLiveSession(options: LiveSessionOptions = {}): AuditSession {
  const env = options.env ?? process.env;
  const credentials = loadCredentials(env);
  const region = (options.region ?? env.NCP_REGION ?? 'KR').toUpperCase();
  return {
    transport: new SignedHttpTransport({
      credentials,
      region,
      fetch: options.fetch,
      objectStorage: options.objectStorage,
      attempts: options.attempts,
      retryDelayMs: options.retryDelayMs,
    }),
    region,
    now: new Date(),
    matchesCallerAccessKey: (k) => credentials.matchesAccessKey(k),
    mock: false,
  };
}

export function createSession(options: LiveSessionOptions & { mock?: boolean } = {}): AuditSession {
  const env = options.env ?? process.env;
  if (options.mock === true) return createMockSession();
  if (options.mock === false) return createLiveSession(options);
  if (isMockEnabled(env)) return createMockSession();
  return createLiveSession(options);
}
