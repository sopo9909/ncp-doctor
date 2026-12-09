import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { assertReadOnly, ReadOnlyViolationError, type NcpRequest } from '../src/index.js';

const allowed: NcpRequest[] = [
  { service: 'vserver', method: 'GET', path: '/vserver/v2/getServerInstanceList' },
  { service: 'vserver', method: 'GET', path: '/vserver/v2/getAccessControlGroupRuleList' },
  { service: 'billing', method: 'GET', path: '/billing/v1/cost/getProductDemandCostList' },
  { service: 'cloudinsight', method: 'GET', path: '/cw_fea/real/cw/api/schema/system/list' },
  { service: 'cloudinsight', method: 'POST', path: '/cw_fea/real/cw/api/data/query' },
  { service: 'subaccount', method: 'GET', path: '/api/v1/sub-accounts' },
  { service: 'subaccount', method: 'GET', path: '/api/v1/sub-accounts/abc-123/access-keys' },
];

const denied: NcpRequest[] = [
  { service: 'vserver', method: 'GET', path: '/vserver/v2/getSomethingElse' },
  { service: 'vserver', method: 'GET', path: '/vserver/v2/getServerPassword' },
  { service: 'vserver', method: 'GET', path: '/vserver/v2/createServerInstances' },
  { service: 'vserver', method: 'GET', path: '/vserver/v2/deleteBlockStorageInstances' },
  { service: 'vserver', method: 'GET', path: '/vserver/v2/terminateServerInstances' },
  { service: 'vserver', method: 'GET', path: '/vserver/v2/stopServerInstances' },
  { service: 'vserver', method: 'GET', path: '/vserver/v2/addAccessControlGroupInboundRule' },
  { service: 'vserver', method: 'POST', path: '/vserver/v2/getServerInstanceList' },
  { service: 'vserver', method: 'GET', path: '/vserver/v2/getServerInstanceList/../createServerInstances' },
  { service: 'billing', method: 'POST', path: '/billing/v1/cost/getProductDemandCostList' },
  { service: 'cloudinsight', method: 'POST', path: '/cw_fea/real/cw/api/data' },
  { service: 'cloudinsight', method: 'POST', path: '/cw_fea/real/cw/api/rule/group' },
  { service: 'cloudinsight', method: 'DELETE', path: '/cw_fea/real/cw/api/schema/system/list' },
  { service: 'subaccount', method: 'POST', path: '/api/v1/sub-accounts/abc-123/access-keys' },
  { service: 'subaccount', method: 'DELETE', path: '/api/v1/sub-accounts/abc-123' },
  { service: 'subaccount', method: 'PUT', path: '/api/v1/sub-accounts/abc-123' },
];

describe('assertReadOnly', () => {
  it.each(allowed)('allows $method $path', (req) => {
    expect(() => assertReadOnly(req)).not.toThrow();
  });

  it.each(denied)('rejects $method $path', (req) => {
    expect(() => assertReadOnly(req)).toThrow(ReadOnlyViolationError);
  });
});

describe('Object Storage client', () => {
  it('imports only read-only S3 commands', () => {
    const source = readFileSync(
      fileURLToPath(new URL('../src/client/object-storage.ts', import.meta.url)),
      'utf8',
    );
    const commands = [...source.matchAll(/\b([A-Z][A-Za-z]+Command)\b/g)].map((m) => m[1]);
    expect(new Set(commands)).toEqual(new Set(['ListBucketsCommand', 'GetBucketAclCommand']));
  });
});
