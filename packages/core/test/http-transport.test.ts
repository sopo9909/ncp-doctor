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
    const transport = new SignedHttpTransport({ credentials: creds(), region: 'KR', fetch: fn });
    await transport.request({ service: 'cloudinsight', method: 'POST', path: '/cw_fea/real/cw/api/data/query', body: { metric: 'avg_cpu_used_rto' } });
    expect(calls[0]!.url).toBe('https://cw.apigw.ntruss.com/cw_fea/real/cw/api/data/query');
    expect(calls[0]!.init.method).toBe('POST');
    expect(calls[0]!.init.body).toBe('{"metric":"avg_cpu_used_rto"}');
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
    const transport = new SignedHttpTransport({ credentials: creds(), region: 'KR', fetch: fn });
    const error = await transport
      .request({ service: 'vserver', method: 'GET', path: '/vserver/v2/getServerInstanceList' })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(NcpApiError);
    const message = safeErrorMessage(error);
    expect(message).toContain('500');
    expect(message).not.toContain('LIVEACCESSKEY0001');
    expect(message).not.toContain('LIVESECRETKEY0001');
  });
});
