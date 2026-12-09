import { describe, expect, it } from 'vitest';
import { FixtureTransport, MOCK_FIXTURE_DIR, NcpCollector, computeCostSummary } from '../src/index.js';
import { MOCK_NOW } from './helpers.js';

describe('computeCostSummary', () => {
  it('uses demandAmount (billed) over useAmount (usage before discount)', async () => {
    const transport = new FixtureTransport(MOCK_FIXTURE_DIR);
    const collector = new NcpCollector(transport, { region: 'KR', now: MOCK_NOW });
    const summary = await computeCostSummary(collector, MOCK_NOW);
    const cdn = summary.items.find((i) => i.code === 'CDN');
    expect(cdn).toMatchObject({ previous: 0, current: 0 });
  });
});
