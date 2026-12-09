import { describe, expect, it } from 'vitest';
import { monitoringDisabled } from '../../src/rules/monitoring-disabled.js';
import { ruleContext, serverListResponse } from '../helpers.js';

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

  it('skips servers younger than the lookback window', async () => {
    const findings = await monitoringDisabled.check(
      ruleContext({
        overrides: {
          'vserver/getServerInstanceList': serverListResponse([
            {
              serverInstanceNo: '1000003',
              serverName: 'brand-new',
              serverInstanceStatus: { code: 'RUN' },
              createDate: '2026-11-28T10:00:00+0900',
            },
          ]),
        },
      }),
    );
    expect(findings).toHaveLength(0);
  });

  it('keeps a monitoring finding when another server metric query fails', async () => {
    const findings = await monitoringDisabled.check(
      ruleContext({
        overrides: {
          'cloudinsight/data-query#instanceNo=1000001': {
            $error: { status: 500, message: 'metric failed' },
          },
        },
      }),
    );
    expect(findings.map((f) => f.resourceId)).toEqual(['1000003']);
  });
});
