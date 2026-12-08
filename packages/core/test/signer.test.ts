import { describe, expect, it } from 'vitest';
import { buildPathWithQuery, createSignature, signedHeaders } from '../src/index.js';

// Expected values were computed independently with:
// printf '<string-to-sign>' | openssl dgst -sha256 -hmac '<secret>' -binary | base64
describe('createSignature (x-ncp-apigw-signature-v2)', () => {
  it('signs GET requests with path and query string', () => {
    const signature = createSignature({
      method: 'GET',
      pathWithQuery: '/vserver/v2/getServerInstanceList?regionCode=KR&responseFormatType=json',
      timestamp: '1733664000000',
      accessKey: 'TESTACCESSKEY',
      secretKey: 'TESTSECRETKEY',
    });
    expect(signature).toBe('UTqScAS+Oa8MSew8ZwMx9mYe6VJ+6iFCtSIhNO5wb+c=');
  });

  it('signs POST requests without a query string', () => {
    const signature = createSignature({
      method: 'POST',
      pathWithQuery: '/cw_fea/real/cw/api/data/query',
      timestamp: '1733664000000',
      accessKey: 'TESTACCESSKEY',
      secretKey: 'TESTSECRETKEY',
    });
    expect(signature).toBe('ocAWHj6Wn50wVla1dMNLHEBxXZXvSG0AxNkw+7HFTC0=');
  });

  it('builds the three NCP auth headers', () => {
    const headers = signedHeaders({
      method: 'GET',
      pathWithQuery: '/vserver/v2/getServerInstanceList?regionCode=KR&responseFormatType=json',
      timestamp: '1733664000000',
      accessKey: 'TESTACCESSKEY',
      secretKey: 'TESTSECRETKEY',
    });
    expect(headers).toEqual({
      'x-ncp-apigw-timestamp': '1733664000000',
      'x-ncp-iam-access-key': 'TESTACCESSKEY',
      'x-ncp-apigw-signature-v2': 'UTqScAS+Oa8MSew8ZwMx9mYe6VJ+6iFCtSIhNO5wb+c=',
    });
  });
});

describe('buildPathWithQuery', () => {
  it('keeps insertion order, skips undefined and encodes values', () => {
    expect(
      buildPathWithQuery('/vserver/v2/getServerInstanceList', {
        regionCode: 'KR',
        pageNo: 1,
        skip: undefined,
        name: 'a b',
      }),
    ).toBe('/vserver/v2/getServerInstanceList?regionCode=KR&pageNo=1&name=a%20b');
  });

  it('returns the bare path without query', () => {
    expect(buildPathWithQuery('/api/v1/sub-accounts', {})).toBe('/api/v1/sub-accounts');
  });
});
