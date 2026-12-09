import { describe, expect, it } from 'vitest';
import { FixtureTransport, MOCK_FIXTURE_DIR, clearRegisteredSecrets, type ObjectStorageReader } from '@ncp-doctor/core';
import { run } from '../src/run.js';

const ACCESS = 'LEAKCHECKACCESSKEY01';
const SECRET = 'LEAKCHECKSECRETKEY01';

async function cli(
  argv: string[],
  options: {
    env?: Record<string, string>;
    fetch?: typeof fetch;
    objectStorage?: ObjectStorageReader;
  } = {},
) {
  let stdout = '';
  let stderr = '';
  const fixtures = new FixtureTransport(MOCK_FIXTURE_DIR);
  const code = await run(argv, {
    env: { NO_COLOR: '1', ...options.env },
    stdout: (s) => (stdout += s),
    stderr: (s) => (stderr += s),
    fetch: options.fetch,
    objectStorage: options.objectStorage ?? {
      listBuckets: () => fixtures.listBuckets(),
      getBucketAcl: (b) => fixtures.getBucketAcl(b),
    },
    retryDelayMs: 0,
  });
  clearRegisteredSecrets();
  return { code, stdout, stderr };
}

const failingFetch = (async () =>
  new Response(JSON.stringify({ error: { message: 'unavailable' } }), { status: 500 })) as typeof fetch;

const failingObjectStorage = {
  listBuckets: async () => {
    throw new Error('unavailable');
  },
  getBucketAcl: async () => {
    throw new Error('unavailable');
  },
};

describe('ncp-doctor audit', () => {
  it('prints a table and score with --mock', async () => {
    const { code, stdout } = await cli(['audit', '--mock']);
    expect(code).toBe(0);
    expect(stdout).toContain('ncp-doctor');
    expect(stdout).toContain('acg-open-admin-port');
    expect(stdout).toContain('종합 점수');
    expect(stdout).toContain('37');
  });

  it('supports --json', async () => {
    const { code, stdout } = await cli(['audit', '--mock', '--json']);
    expect(code).toBe(0);
    expect(JSON.parse(stdout).score.overall).toBe(37);
  });

  it('supports --markdown', async () => {
    const { stdout } = await cli(['audit', '--mock', '--markdown']);
    expect(stdout).toMatch(/^# ncp-doctor 점검 리포트/);
  });

  it('honors NCP_DOCTOR_MOCK=1', async () => {
    const { code, stdout } = await cli(['audit', '--json'], { env: { NCP_DOCTOR_MOCK: '1' } });
    expect(code).toBe(0);
    expect(JSON.parse(stdout).mock).toBe(true);
  });

  it('exits 1 when the score is below --fail-under', async () => {
    const { code } = await cli(['audit', '--mock', '--json', '--fail-under', '50']);
    expect(code).toBe(1);
  });

  it('exits 2 with guidance when credentials are missing', async () => {
    const { code, stderr } = await cli(['audit']);
    expect(code).toBe(2);
    expect(stderr).toContain('NCP_ACCESS_KEY');
    expect(stderr).toContain('NCP_SECRET_KEY');
  });

  it('rejects conflicting output flags', async () => {
    const { code } = await cli(['audit', '--mock', '--json', '--markdown']);
    expect(code).toBe(2);
  });

  it('exits 2 when every rule errors because the API is down', async () => {
    const { code, stdout, stderr } = await cli(['audit', '--json'], {
      env: { NCP_ACCESS_KEY: ACCESS, NCP_SECRET_KEY: SECRET },
      fetch: failingFetch,
      objectStorage: failingObjectStorage,
    });
    expect(code).toBe(2);
    expect(stderr).toMatch(/점검을 완료하지 못했/);
    expect(stderr).toMatch(/네트워크|API/);
    const report = JSON.parse(stdout);
    expect(report.score.overall).toBeNull();
    expect(report.authFailed).toBe(false);
  });

  it('still writes a markdown report when the audit is unusable', async () => {
    const { code, stdout, stderr } = await cli(['audit', '--markdown'], {
      env: { NCP_ACCESS_KEY: ACCESS, NCP_SECRET_KEY: SECRET },
      fetch: failingFetch,
      objectStorage: failingObjectStorage,
    });
    expect(code).toBe(2);
    expect(stderr).toMatch(/점검을 완료하지 못했/);
    expect(stdout).toMatch(/^# ncp-doctor 점검 리포트/);
    expect(stdout).toContain('점검하지 못한 규칙');
  });

  it('exits 2 rather than 1 when --fail-under is set but the audit is unusable', async () => {
    const { code, stderr } = await cli(['audit', '--json', '--fail-under', '50'], {
      env: { NCP_ACCESS_KEY: ACCESS, NCP_SECRET_KEY: SECRET },
      fetch: failingFetch,
      objectStorage: failingObjectStorage,
    });
    expect(code).toBe(2);
    expect(stderr).toMatch(/점검을 완료하지 못했/);
    expect(stderr).not.toMatch(/기준 50점보다 낮습니다/);
  });
});

describe('secret handling in live mode', () => {
  // Simulates the NCP gateway: serves fixture data, but echoes the caller's keys in an error body.
  const fixtures = new FixtureTransport(MOCK_FIXTURE_DIR);
  const fakeFetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith('getProductDemandCostList')) {
      return new Response(
        JSON.stringify({ responseError: { returnCode: '500', returnMessage: `internal error for ${ACCESS} ${SECRET}` } }),
        { status: 500 },
      );
    }
    const query = Object.fromEntries(url.searchParams);
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    const service = url.hostname.startsWith('cw.')
      ? 'cloudinsight'
      : url.hostname.startsWith('subaccount.')
        ? 'subaccount'
        : url.hostname.startsWith('billingapi.')
          ? 'billing'
          : 'vserver';
    const data = await fixtures.request({ service, method: (init?.method ?? 'GET') as 'GET', path: url.pathname, query, body });
    return new Response(JSON.stringify(data), { status: 200 });
  }) as typeof fetch;

  it.each([[[]], [['--json']], [['--markdown']]])('never prints keys (%j)', async (flags) => {
    const { stdout, stderr } = await cli(['audit', ...flags], {
      env: { NCP_ACCESS_KEY: ACCESS, NCP_SECRET_KEY: SECRET },
      fetch: fakeFetch,
    });
    const all = stdout + stderr;
    expect(all).toContain('cost-spike');
    expect(all).not.toContain(ACCESS);
    expect(all).not.toContain(SECRET);
  });

  it('uses live data when keys are set', async () => {
    const { stdout } = await cli(['audit', '--json'], {
      env: { NCP_ACCESS_KEY: ACCESS, NCP_SECRET_KEY: SECRET },
      fetch: fakeFetch,
    });
    const report = JSON.parse(stdout);
    expect(report.mock).toBe(false);
    expect(report.results.find((r: { rule: { id: string } }) => r.rule.id === 'cost-spike').status).toBe('error');
  });
});
