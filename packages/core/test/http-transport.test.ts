import { afterEach, describe, expect, it } from 'vitest';
import {
  clearRegisteredSecrets,
  createSignature,
  Credentials,
  NcpApiError,
  NcpPermissionError,
  ReadOnlyViolationError,
  safeErrorMessage,
  SignedHttpTransport,
} from '../src/index.js';

type Call = { url: string; init: RequestInit };

function fakeFetch(respond: (call: Call) => Response) {
  const calls: Call[] = [];
  const fn = async (input: string | URL | Request, init?: RequestInit) => {
    const call = { url: String(input), init: init ?? {} };
    calls.push(call);
    return respond(call);
  };
  return { fn: fn as typeof fetch, calls };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const creds = () => new Credentials('LIVEACCESSKEY0001', 'LIVESECRETKEY0001');

afterEach(() => clearRegisteredSecrets());

describe('SignedHttpTransport', () => {
  it('sends signed GET requests to the right host with json format', async () => {
    const { fn, calls } = fakeFetch(() => json({ ok: true }));
    const transport = new SignedHttpTransport({ credentials: creds(), region: 'KR', fetch: fn, clock: () => 1733664000000 });

    await transport.request({ service: 'vserver', method: 'GET', path: '/vserver/v2/getServerInstanceList', query: { regionCode: 'KR' } });

    expect(calls).toHaveLength(1);
    const call = calls[0]!;
    expect(call.url).toBe('https://ncloud.apigw.ntruss.com/vserver/v2/getServerInstanceList?regionCode=KR&responseFormatType=json');
    const headers = new Headers(call.init.headers);
    expect(headers.get('x-ncp-region_code')).toBe('KR');
    expect(headers.get('x-ncp-iam-access-key')).toBe('LIVEACCESSKEY0001');
    expect(headers.get('x-ncp-apigw-timestamp')).toBe('1733664000000');
    expect(headers.get('x-ncp-apigw-signature-v2')).toBe(
      createSignature({
        method: 'GET',
        pathWithQuery: '/vserver/v2/getServerInstanceList?regionCode=KR&responseFormatType=json',
        timestamp: '1733664000000',
        accessKey: 'LIVEACCESSKEY0001',
        secretKey: 'LIVESECRETKEY0001',
      }),
    );
  });

  it('sends Cloud Insight queries as JSON POST bodies', async () => {
    const { fn, calls } = fakeFetch(() => json([]));
    const transport = new SignedHttpTransport({ credentials: creds(), region: 'SGN', fetch: fn });
    await transport.request({ service: 'cloudinsight', method: 'POST', path: '/cw_fea/real/cw/api/data/query', body: { metric: 'avg_cpu_used_rto' } });
    expect(calls[0]!.url).toBe('https://cw.apigw.ntruss.com/cw_fea/real/cw/api/data/query');
    expect(calls[0]!.init.method).toBe('POST');
    expect(calls[0]!.init.body).toBe('{"metric":"avg_cpu_used_rto"}');
    expect(new Headers(calls[0]!.init.headers).get('x-ncp-region_code')).toBe('SGN');
  });

  it('refuses write operations before any network call', async () => {
    const { fn, calls } = fakeFetch(() => json({}));
    const transport = new SignedHttpTransport({ credentials: creds(), region: 'KR', fetch: fn });
    await expect(
      transport.request({ service: 'vserver', method: 'GET', path: '/vserver/v2/terminateServerInstances' }),
    ).rejects.toBeInstanceOf(ReadOnlyViolationError);
    expect(calls).toHaveLength(0);
  });

  it('maps 401/403 to NcpPermissionError', async () => {
    const { fn } = fakeFetch(() => json({ error: { errorCode: '210', message: 'Permission Denied' } }, 403));
    const transport = new SignedHttpTransport({ credentials: creds(), region: 'KR', fetch: fn });
    await expect(
      transport.request({ service: 'billing', method: 'GET', path: '/billing/v1/cost/getProductDemandCostList' }),
    ).rejects.toBeInstanceOf(NcpPermissionError);
  });

  it('maps other failures to NcpApiError and redacts echoed keys', async () => {
    const { fn } = fakeFetch(() =>
      json({ responseError: { returnCode: '500', returnMessage: 'bad key LIVEACCESSKEY0001 / LIVESECRETKEY0001' } }, 500),
    );
    const transport = new SignedHttpTransport({
      credentials: creds(),
      region: 'KR',
      fetch: fn,
      retryDelayMs: 0,
    });
    const error = await transport
      .request({ service: 'vserver', method: 'GET', path: '/vserver/v2/getServerInstanceList' })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(NcpApiError);
    const message = safeErrorMessage(error);
    expect(message).toContain('500');
    expect(message).not.toContain('LIVEACCESSKEY0001');
    expect(message).not.toContain('LIVESECRETKEY0001');
  });

  it('throws NcpApiError when HTTP 200 nested CommonResponse returnCode is not 0', async () => {
    const { fn } = fakeFetch(() =>
      json({
        getServerInstanceListResponse: {
          returnCode: '999',
          returnMessage: 'unexpected error',
        },
      }),
    );
    const transport = new SignedHttpTransport({ credentials: creds(), region: 'KR', fetch: fn });
    const error = await transport
      .request({ service: 'vserver', method: 'GET', path: '/vserver/v2/getServerInstanceList' })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(NcpApiError);
    expect(error).not.toBeInstanceOf(NcpPermissionError);
  });

  it('throws when HTTP 200 has a top-level responseError', async () => {
    const { fn } = fakeFetch(() =>
      json({ responseError: { returnCode: '500', returnMessage: 'application error' } }),
    );
    const transport = new SignedHttpTransport({ credentials: creds(), region: 'KR', fetch: fn });
    await expect(
      transport.request({ service: 'vserver', method: 'GET', path: '/vserver/v2/getServerInstanceList' }),
    ).rejects.toBeInstanceOf(NcpApiError);
  });

  it('throws NcpPermissionError when HTTP 200 returnCode is 210', async () => {
    const { fn } = fakeFetch(() => json({ returnCode: '210', returnMessage: 'Permission Denied' }));
    const transport = new SignedHttpTransport({ credentials: creds(), region: 'KR', fetch: fn });
    await expect(
      transport.request({ service: 'billing', method: 'GET', path: '/billing/v1/cost/getProductDemandCostList' }),
    ).rejects.toBeInstanceOf(NcpPermissionError);
  });

  it('returns Cloud Insight HTTP 200 arrays as success', async () => {
    const series = [{ dps: [[1, 0.2]] }];
    const { fn } = fakeFetch(() => json(series));
    const transport = new SignedHttpTransport({ credentials: creds(), region: 'KR', fetch: fn });
    await expect(
      transport.request({
        service: 'cloudinsight',
        method: 'POST',
        path: '/cw_fea/real/cw/api/data/query',
        body: { metric: 'avg_cpu_used_rto' },
      }),
    ).resolves.toEqual(series);
  });

  it('returns HTTP 200 CommonResponse returnCode 0 as success', async () => {
    const body = {
      getServerInstanceListResponse: {
        totalRows: 0,
        serverInstanceList: [],
        returnCode: '0',
        returnMessage: 'success',
      },
    };
    const { fn } = fakeFetch(() => json(body));
    const transport = new SignedHttpTransport({ credentials: creds(), region: 'KR', fetch: fn });
    await expect(
      transport.request({ service: 'vserver', method: 'GET', path: '/vserver/v2/getServerInstanceList' }),
    ).resolves.toEqual(body);
  });

  it('retries HTTP 500 then maps NcpApiError after attempts are exhausted', async () => {
    const { fn, calls } = fakeFetch(() => json({ error: { errorCode: '500', message: 'boom' } }, 500));
    const transport = new SignedHttpTransport({
      credentials: creds(),
      region: 'KR',
      fetch: fn,
      retryDelayMs: 0,
    });
    await expect(
      transport.request({ service: 'vserver', method: 'GET', path: '/vserver/v2/getServerInstanceList' }),
    ).rejects.toBeInstanceOf(NcpApiError);
    expect(calls).toHaveLength(3);
  });

  it('retries HTTP 429 then maps NcpApiError after attempts are exhausted', async () => {
    const { fn, calls } = fakeFetch(() => json({ error: { errorCode: '429', message: 'slow down' } }, 429));
    const transport = new SignedHttpTransport({
      credentials: creds(),
      region: 'KR',
      fetch: fn,
      retryDelayMs: 0,
    });
    await expect(
      transport.request({ service: 'vserver', method: 'GET', path: '/vserver/v2/getServerInstanceList' }),
    ).rejects.toBeInstanceOf(NcpApiError);
    expect(calls).toHaveLength(3);
  });

  it('does not retry HTTP 403', async () => {
    const { fn, calls } = fakeFetch(() => json({ error: { errorCode: '403', message: 'denied' } }, 403));
    const transport = new SignedHttpTransport({
      credentials: creds(),
      region: 'KR',
      fetch: fn,
      retryDelayMs: 0,
    });
    await expect(
      transport.request({ service: 'vserver', method: 'GET', path: '/vserver/v2/getServerInstanceList' }),
    ).rejects.toBeInstanceOf(NcpPermissionError);
    expect(calls).toHaveLength(1);
  });

  it('retries two HTTP 500 responses then succeeds with a new signature', async () => {
    let n = 0;
    let t = 1_733_664_000_000;
    const { fn, calls } = fakeFetch(() => {
      n += 1;
      if (n < 3) return json({ error: { errorCode: '500', message: 'boom' } }, 500);
      return json({ ok: true });
    });
    const transport = new SignedHttpTransport({
      credentials: creds(),
      region: 'KR',
      fetch: fn,
      clock: () => (t += 1000),
      retryDelayMs: 0,
    });
    await expect(
      transport.request({ service: 'vserver', method: 'GET', path: '/vserver/v2/getServerInstanceList' }),
    ).resolves.toEqual({ ok: true });
    expect(calls).toHaveLength(3);
    const stamps = calls.map((c) => new Headers(c.init.headers).get('x-ncp-apigw-timestamp'));
    expect(new Set(stamps).size).toBe(3);
  });
});
