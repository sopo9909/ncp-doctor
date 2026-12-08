import { describe, expect, it } from 'vitest';
import { monitoringDisabled } from '../../src/rules/monitoring-disabled.js';
import { ruleContext } from '../helpers.js';

describe('monitoring-disabled', () => {
  it('flags running servers without any Cloud Insight datapoints', async () => {
    const findings = await monitoringDisabled.check(ruleContext());
    expect(findings.map((f) => f.resourceId)).toEqual(['1000003']);
    expect(findings[0]!.resourceName).toBe('legacy-db');
  });

  it('does not flag stopped servers', async () => {
    const findings = await monitoringDisabled.check(ruleContext());
    expect(findings.map((f) => f.resourceId)).not.toContain('1000004');
  });
});
