import { describe, expect, it } from 'vitest';
import { publicBucket } from '../../src/rules/public-bucket.js';
import { ruleContext } from '../helpers.js';

describe('public-bucket', () => {
  it('flags buckets granting access to AllUsers', async () => {
    const findings = await publicBucket.check(ruleContext());
    expect(findings).toHaveLength(1);
    expect(findings[0]!.resourceId).toBe('public-assets');
    expect(findings[0]!.details?.permissions).toEqual(['AllUsers:READ']);
  });

  it('also flags AuthenticatedUsers grants', async () => {
    const findings = await publicBucket.check(
      ruleContext({
        overrides: {
          'objectstorage/bucket-acl#bucket=private-logs': {
            grants: [
              { granteeType: 'Group', granteeUri: 'http://acs.amazonaws.com/groups/global/AuthenticatedUsers', permission: 'WRITE' },
            ],
          },
        },
      }),
    );
    expect(findings.map((f) => f.resourceId).sort()).toEqual(['private-logs', 'public-assets']);
  });
});
