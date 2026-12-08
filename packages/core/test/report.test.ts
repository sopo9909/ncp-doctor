import { describe, expect, it } from 'vitest';
import { costSummary, createMockSession, explain, runAudit, toJson, toMarkdown } from '../src/index.js';

describe('reports', () => {
  it('renders a markdown report with score, findings and remediation', async () => {
    const md = toMarkdown(await runAudit(createMockSession()));
    expect(md).toMatch(/^# ncp-doctor 점검 리포트/);
    expect(md).toContain('| 종합 | **37** / 100 (F) |');
    expect(md).toContain('`acg-open-admin-port`');
    expect(md).toContain('ops-acg');
    expect(md).toContain('## 고치는 방법');
    expect(md).toContain('목업 데이터');
  });

  it('renders JSON that round-trips', async () => {
    const report = await runAudit(createMockSession());
    const parsed = JSON.parse(toJson(report));
    expect(parsed.schemaVersion).toBe(1);
    expect(parsed.score.overall).toBe(37);
    expect(parsed.results).toHaveLength(10);
  });
});

describe('costSummary', () => {
  it('summarizes the last two complete months per service', async () => {
    const summary = await costSummary(createMockSession());
    expect(summary.previousMonth).toBe('202610');
    expect(summary.currentMonth).toBe('202611');
    expect(summary.totalPrevious).toBe(367000);
    expect(summary.totalCurrent).toBe(534000);
    expect(summary.items[0]).toMatchObject({ code: 'SVR', current: 310000 });
    expect(summary.items.find((i) => i.code === 'BST')).toMatchObject({ previous: 42000, current: 0, changePercent: -100 });
  });
});

describe('explain', () => {
  it('explains a rule id', () => {
    const text = explain('public-bucket');
    expect(text).toContain('public-bucket');
    expect(text).toContain('고치는 방법');
  });

  it('explains a finding id using a report', async () => {
    const report = await runAudit(createMockSession());
    const text = explain('unattached-public-ip/2000002', report);
    expect(text).toContain('101.79.0.99');
  });

  it('returns null for unknown ids', () => {
    expect(explain('nope')).toBeNull();
  });
});
