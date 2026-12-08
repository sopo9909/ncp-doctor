import { describe, expect, it } from 'vitest';
import { FixtureTransport, MOCK_FIXTURE_DIR, ReadOnlyViolationError } from '../src/index.js';

describe('FixtureTransport', () => {
  const transport = new FixtureTransport(MOCK_FIXTURE_DIR);

  it('serves action-style vserver responses', async () => {
    const res = await transport.request<{ getServerInstanceListResponse: { totalRows: number } }>({
      service: 'vserver',
      method: 'GET',
      path: '/vserver/v2/getServerInstanceList',
    });
    expect(res.getServerInstanceListResponse.totalRows).toBe(4);
  });

  it('resolves query variants', async () => {
    const res = await transport.request<{ getAccessControlGroupRuleListResponse: { totalRows: number } }>({
      service: 'vserver',
      method: 'GET',
      path: '/vserver/v2/getAccessControlGroupRuleList',
      query: { accessControlGroupNo: '102' },
    });
    expect(res.getAccessControlGroupRuleListResponse.totalRows).toBe(4);
  });

  it('resolves REST path variants and body variants', async () => {
    const keys = await transport.request<unknown[]>({
      service: 'subaccount',
      method: 'GET',
      path: '/api/v1/sub-accounts/11111111-aaaa-bbbb-cccc-000000000002/access-keys',
    });
    expect(keys).toHaveLength(1);

    const series = await transport.request<unknown[]>({
      service: 'cloudinsight',
      method: 'POST',
      path: '/cw_fea/real/cw/api/data/query',
      body: { dimensions: { instanceNo: '1000002' } },
    });
    expect(series).toHaveLength(7);
  });

  it('serves Object Storage buckets and ACLs', async () => {
    expect((await transport.listBuckets()).map((b) => b.name)).toEqual(['public-assets', 'private-logs']);
    const acl = await transport.getBucketAcl('public-assets');
    expect(acl.grants.some((g) => g.granteeUri?.endsWith('AllUsers'))).toBe(true);
  });

  it('applies the same read-only guard as the live transport', async () => {
    await expect(
      transport.request({ service: 'vserver', method: 'GET', path: '/vserver/v2/createPublicIpInstance' }),
    ).rejects.toBeInstanceOf(ReadOnlyViolationError);
  });

  it('supports per-test overrides', async () => {
    const custom = new FixtureTransport(MOCK_FIXTURE_DIR, {
      overrides: { 'objectstorage/buckets': [] },
    });
    expect(await custom.listBuckets()).toEqual([]);
  });
});
