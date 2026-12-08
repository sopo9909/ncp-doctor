import { describe, expect, it } from 'vitest';
import { costSpike } from '../../src/rules/cost-spike.js';
import { ruleContext } from '../helpers.js';

describe('cost-spike', () => {
  it('compares the last two complete months per service', async () => {
    const findings = await costSpike.check(ruleContext());
    expect(findings.map((f) => f.resourceId).sort()).toEqual(['CDB_MYSQL', 'NET_SVR']);
    const network = findings.find((f) => f.resourceId === 'NET_SVR')!;
    expect(network.details).toMatchObject({ previousMonth: '202610', currentMonth: '202611', previous: 20000, current: 95000 });
    expect(network.details?.changePercent).toBe(375);
  });

  it('ignores small absolute increases and normal growth', async () => {
    const ids = (await costSpike.check(ruleContext())).map((f) => f.resourceId);
    expect(ids).not.toContain('OBJ');
    expect(ids).not.toContain('SVR');
    expect(ids).not.toContain('BST');
  });

  it('respects configured thresholds', async () => {
    const findings = await costSpike.check(ruleContext({ config: { costSpikePercent: 400 } }));
    expect(findings.map((f) => f.resourceId)).toEqual(['CDB_MYSQL']);
  });
});
