import { inspect } from 'node:util';
import { describe, expect, it } from 'vitest';
import {
  ALL_RULES,
  FixtureTransport,
  MOCK_FIXTURE_DIR,
  createLiveSession,
  createMockSession,
  isUnusableReport,
  runAudit,
  type Transport,
} from '../src/index.js';
import { MOCK_CALLER_KEY, MOCK_NOW } from './helpers.js';

function sessionOf(transport: Transport) {
  return {
    transport,
    region: 'KR',
    now: MOCK_NOW,
    matchesCallerAccessKey: (k: string) => k === MOCK_CALLER_KEY,
    mock: true,
  };
}

describe('rule registry', () => {
  it('has 10 rules with unique ids and full metadata', () => {
    expect(ALL_RULES).toHaveLength(10);
    expect(new Set(ALL_RULES.map((r) => r.id)).size).toBe(10);
    for (const rule of ALL_RULES) {
      expect(rule.title).toBeTruthy();
      expect(rule.description).toBeTruthy();
      expect(rule.remediation).toBeTruthy();
      expect(['critical', 'high', 'medium', 'low']).toContain(rule.severity);
      expect(['cost', 'security']).toContain(rule.category);
    }
  });
});

describe('runAudit on the mock account', () => {
  it('finds every seeded problem and scores the account', async () => {
    const report = await runAudit(createMockSession());
    expect(report.mock).toBe(true);
    expect(report.authFailed).toBe(false);
    expect(report.generatedAt).toBe(MOCK_NOW.toISOString());
    expect(report.results.every((r) => r.status === 'fail')).toBe(true);
    expect(report.summary.findings).toBe(12);
    expect(report.summary.bySeverity).toEqual({ critical: 3, high: 3, medium: 3, low: 3 });
    expect(report.score).toMatchObject({ cost: 66, security: 8, overall: 37, grade: 'F' });
  });

  it('filters by category and rule id', async () => {
    const security = await runAudit({ ...createMockSession(), categories: ['security'] });
    expect(security.results.every((r) => r.rule.category === 'security')).toBe(true);
    const single = await runAudit({ ...createMockSession(), ruleIds: ['public-bucket'] });
    expect(single.results.map((r) => r.rule.id)).toEqual(['public-bucket']);
  });

  it('marks rules as skipped on permission errors', async () => {
    const transport = new FixtureTransport(MOCK_FIXTURE_DIR, {
      overrides: { 'billing/getProductDemandCostList': { $error: { status: 403, message: 'Permission Denied' } } },
    });
    const report = await runAudit(sessionOf(transport));
    const spike = report.results.find((r) => r.rule.id === 'cost-spike')!;
    expect(spike.status).toBe('skipped');
    expect(spike.message).toMatch(/권한/);
    expect(report.authFailed).toBe(false);
  });

  it('treats an all-skipped run as an auth failure, not a clean score', async () => {
    const transport = new FixtureTransport(MOCK_FIXTURE_DIR, {
      overrides: {
        'vserver/getServerInstanceList': { $error: { status: 403, message: 'Permission Denied' } },
        'vserver/getPublicIpInstanceList': { $error: { status: 403, message: 'Permission Denied' } },
        'vserver/getBlockStorageInstanceList': { $error: { status: 403, message: 'Permission Denied' } },
        'vserver/getBlockStorageSnapshotInstanceList': { $error: { status: 403, message: 'Permission Denied' } },
        'vserver/getAccessControlGroupList': { $error: { status: 403, message: 'Permission Denied' } },
        'billing/getProductDemandCostList': { $error: { status: 403, message: 'Permission Denied' } },
        'objectstorage/buckets': { $error: { status: 403, message: 'Permission Denied' } },
        'subaccount/sub-accounts': { $error: { status: 403, message: 'Permission Denied' } },
        'cloudinsight/schema-system-list': { $error: { status: 403, message: 'Permission Denied' } },
      },
    });
    const report = await runAudit(sessionOf(transport));
    expect(report.authFailed).toBe(true);
    expect(report.results.every((r) => r.status === 'skipped')).toBe(true);
    expect(report.score.overall).toBeNull();
    expect(isUnusableReport(report.results)).toBe(true);
  });

  it('marks rules as error on unexpected failures with redacted messages', async () => {
    const base = new FixtureTransport(MOCK_FIXTURE_DIR);
    const transport: Transport = {
      request: async (req) => {
        if (req.path.endsWith('getPublicIpInstanceList')) throw new Error('boom');
        return base.request(req);
      },
      listBuckets: () => base.listBuckets(),
      getBucketAcl: (b) => base.getBucketAcl(b),
    };
    const report = await runAudit(sessionOf(transport));
    const ip = report.results.find((r) => r.rule.id === 'unattached-public-ip')!;
    expect(ip.status).toBe('error');
    expect(ip.message).toBe('boom');
  });

  it('treats an all-error run as unusable (overall null)', async () => {
    const transport: Transport = {
      request: async () => {
        throw new Error('network down');
      },
      listBuckets: async () => {
        throw new Error('network down');
      },
      getBucketAcl: async () => {
        throw new Error('network down');
      },
    };
    const report = await runAudit(sessionOf(transport));
    expect(report.authFailed).toBe(false);
    expect(report.results.every((r) => r.status === 'error')).toBe(true);
    expect(report.score.overall).toBeNull();
    expect(isUnusableReport(report.results)).toBe(true);
  });
});

describe('live session secrets', () => {
  it('does not keep the caller access key as an enumerable session field', () => {
    const session = createLiveSession({
      env: { NCP_ACCESS_KEY: 'LEAKKEY0001', NCP_SECRET_KEY: 'LEAKSECRET0001' },
      objectStorage: {
        listBuckets: async () => [],
        getBucketAcl: async () => ({ grants: [] }),
      },
    });
    const dumped = [JSON.stringify(session), inspect(session), String(session)].join('\n');
    expect(dumped).not.toContain('LEAKKEY0001');
    expect(dumped).not.toContain('LEAKSECRET0001');
    expect(session).not.toHaveProperty('callerAccessKey');
  });
});
