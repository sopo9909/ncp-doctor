import { describe, expect, it } from 'vitest';
import { rootKeyUsage } from '../../src/rules/root-key-usage.js';
import { ruleContext } from '../helpers.js';

describe('root-key-usage', () => {
  it('flags a caller key that does not belong to any sub account', async () => {
    const findings = await rootKeyUsage.check(ruleContext());
    expect(findings).toHaveLength(1);
    expect(findings[0]!.resourceId).toBe('caller');
  });

  it('passes when the caller key belongs to a sub account', async () => {
    const findings = await rootKeyUsage.check(ruleContext({ callerAccessKey: 'ncp_iam_MOCKAUDITORNEW01' }));
    expect(findings).toEqual([]);
  });

  it('never puts the access key itself in the finding', async () => {
    const findings = await rootKeyUsage.check(ruleContext());
    expect(JSON.stringify(findings)).not.toContain('MOCKROOTACCESSKEY000');
  });
});
