import { describe, expect, it } from 'vitest';
import { idleServer } from '../../src/rules/idle-server.js';
import { ruleContext, serverListResponse } from '../helpers.js';

describe('idle-server', () => {
  it('flags running servers whose average CPU is below the threshold', async () => {
    const findings = await idleServer.check(ruleContext());
    expect(findings.map((f) => f.resourceId)).toEqual(['1000002']);
    expect(findings[0]!.resourceName).toBe('batch-old');
    expect(findings[0]!.details?.avgCpuPercent).toBeCloseTo(1.2, 1);
  });

  it('ignores stopped servers and servers without metric data', async () => {
    const findings = await idleServer.check(ruleContext());
    const ids = findings.map((f) => f.resourceId);
    expect(ids).not.toContain('1000003');
    expect(ids).not.toContain('1000004');
  });

  it('respects a custom threshold (boundary is exclusive)', async () => {
    const none = await idleServer.check(ruleContext({ config: { idleCpuPercent: 1.2 } }));
    expect(none).toHaveLength(0);
    const both = await idleServer.check(ruleContext({ config: { idleCpuPercent: 50 } }));
    expect(both.map((f) => f.resourceId).sort()).toEqual(['1000001', '1000002']);
  });

  it('keeps an idle-server finding when another metric query fails', async () => {
    const findings = await idleServer.check(
      ruleContext({
        overrides: {
          'cloudinsight/data-query#instanceNo=1000001': {
            $error: { status: 500, message: 'metric failed' },
          },
        },
      }),
    );
    expect(findings.map((f) => f.resourceId)).toEqual(['1000002']);
  });

  it('skips servers younger than the lookback window', async () => {
    const findings = await idleServer.check(
      ruleContext({
        overrides: {
          'vserver/getServerInstanceList': serverListResponse([
            {
              serverInstanceNo: '1000002',
              serverName: 'brand-new-batch',
              serverInstanceStatus: { code: 'RUN' },
              createDate: '2026-11-28T10:00:00+0900',
            },
          ]),
        },
      }),
    );
    expect(findings).toHaveLength(0);
  });
});
