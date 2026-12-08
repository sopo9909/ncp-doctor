import { describe, expect, it } from 'vitest';
import { unattachedBlockStorage } from '../../src/rules/unattached-block-storage.js';
import { ruleContext } from '../helpers.js';

describe('unattached-block-storage', () => {
  it('flags detached block storage volumes with their size', async () => {
    const findings = await unattachedBlockStorage.check(ruleContext());
    expect(findings).toHaveLength(1);
    expect(findings[0]!.resourceId).toBe('3000002');
    expect(findings[0]!.resourceName).toBe('old-data-500g');
    expect(findings[0]!.details?.sizeGiB).toBe(500);
  });

  it('does not flag attached volumes', async () => {
    const findings = await unattachedBlockStorage.check(ruleContext());
    expect(findings.map((f) => f.resourceId)).not.toContain('3000001');
  });
});
