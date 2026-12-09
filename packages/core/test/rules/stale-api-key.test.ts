import { describe, expect, it } from 'vitest';
import { staleApiKey } from '../../src/rules/stale-api-key.js';
import { ruleContext } from '../helpers.js';

describe('stale-api-key', () => {
  it('flags active sub-account keys older than 90 days', async () => {
    const findings = await staleApiKey.check(ruleContext());
    expect(findings).toHaveLength(1);
    expect(findings[0]!.resourceId).toBe('deploy-bot:ncp_****0001');
    expect(findings[0]!.details?.ageDays).toBe(324);
  });

  it('ignores inactive keys and young keys', async () => {
    const findings = await staleApiKey.check(ruleContext());
    expect(findings.some((f) => f.resourceId.startsWith('auditor:'))).toBe(false);
  });

  it('masks access keys in findings', async () => {
    const text = JSON.stringify(await staleApiKey.check(ruleContext()));
    expect(text).not.toContain('ncp_iam_MOCKDEPLOYOLD0001');
    expect(text).toContain('ncp_****0001');
  });

  it('keeps a stale-key finding when a later sub-account key list fails', async () => {
    const findings = await staleApiKey.check(
      ruleContext({
        overrides: {
          'subaccount/access-keys#subAccountId=11111111-aaaa-bbbb-cccc-000000000002': {
            $error: { status: 500, message: 'keys timeout' },
          },
        },
      }),
    );
    expect(findings).toHaveLength(1);
    expect(findings[0]!.resourceId).toBe('deploy-bot:ncp_****0001');
  });
});
