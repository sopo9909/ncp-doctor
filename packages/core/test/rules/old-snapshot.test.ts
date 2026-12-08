import { describe, expect, it } from 'vitest';
import { oldSnapshot } from '../../src/rules/old-snapshot.js';
import { ruleContext } from '../helpers.js';

describe('old-snapshot', () => {
  it('flags snapshots older than the configured age', async () => {
    const findings = await oldSnapshot.check(ruleContext());
    expect(findings.map((f) => f.resourceId)).toEqual(['4000001']);
    expect(findings[0]!.details?.ageDays).toBe(260);
  });

  it('uses the configured age threshold', async () => {
    expect(await oldSnapshot.check(ruleContext({ config: { snapshotMaxAgeDays: 300 } }))).toHaveLength(0);
    expect(await oldSnapshot.check(ruleContext({ config: { snapshotMaxAgeDays: 5 } }))).toHaveLength(2);
  });
});
