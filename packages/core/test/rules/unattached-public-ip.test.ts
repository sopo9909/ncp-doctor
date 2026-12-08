import { describe, expect, it } from 'vitest';
import { unattachedPublicIp } from '../../src/rules/unattached-public-ip.js';
import { ruleContext } from '../helpers.js';

describe('unattached-public-ip', () => {
  it('flags public IPs that are not assigned to a server', async () => {
    const findings = await unattachedPublicIp.check(ruleContext());
    expect(findings).toHaveLength(1);
    expect(findings[0]!.resourceId).toBe('2000002');
    expect(findings[0]!.resourceName).toBe('101.79.0.99');
  });

  it('returns nothing when every IP is attached', async () => {
    const findings = await unattachedPublicIp.check(
      ruleContext({
        overrides: {
          'vserver/getPublicIpInstanceList': {
            getPublicIpInstanceListResponse: {
              totalRows: 1,
              publicIpInstanceList: [{ publicIpInstanceNo: '1', publicIp: '1.1.1.1', serverInstanceNo: '9', serverName: 'x' }],
            },
          },
        },
      }),
    );
    expect(findings).toEqual([]);
  });
});
