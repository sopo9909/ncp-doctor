import {
  FixtureTransport,
  NcpCollector,
  DEFAULT_CONFIG,
  MOCK_FIXTURE_DIR,
  loadFixtureMeta,
  type AuditConfig,
  type RuleContext,
} from '../src/index.js';

export const MOCK_NOW = new Date(loadFixtureMeta(MOCK_FIXTURE_DIR).now);
export const MOCK_CALLER_KEY = loadFixtureMeta(MOCK_FIXTURE_DIR).callerAccessKey;

export function ruleContext(
  options: {
    overrides?: Record<string, unknown>;
    config?: Partial<AuditConfig>;
    callerAccessKey?: string;
    now?: Date;
  } = {},
): RuleContext {
  const transport = new FixtureTransport(MOCK_FIXTURE_DIR, { overrides: options.overrides });
  const now = options.now ?? MOCK_NOW;
  return {
    collector: new NcpCollector(transport, { region: 'KR', now }),
    config: { ...DEFAULT_CONFIG, ...options.config },
    now,
    region: 'KR',
    matchesCallerAccessKey: (k) => k === (options.callerAccessKey ?? MOCK_CALLER_KEY),
  };
}

export function serverListResponse(servers: Array<Record<string, unknown>>) {
  return {
    getServerInstanceListResponse: {
      totalRows: servers.length,
      serverInstanceList: servers,
      returnCode: '0',
      returnMessage: 'success',
    },
  };
}
