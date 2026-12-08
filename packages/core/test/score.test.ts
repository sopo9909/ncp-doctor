import { describe, expect, it } from 'vitest';
import { computeScore, gradeFor, type RuleResult, type Severity, type Category } from '../src/index.js';

function result(id: string, category: Category, severity: Severity, findings: number, status?: RuleResult['status']): RuleResult {
  return {
    rule: { id, category, severity, title: id, description: '', remediation: '' },
    status: status ?? (findings > 0 ? 'fail' : 'pass'),
    findings: Array.from({ length: findings }, (_, i) => ({
      id: `${id}/${i}`,
      ruleId: id,
      category,
      severity,
      resourceId: String(i),
      message: '',
    })),
  };
}

describe('computeScore', () => {
  it('gives 100 / A to a clean account', () => {
    const score = computeScore([result('a', 'cost', 'high', 0), result('b', 'security', 'critical', 0)]);
    expect(score).toMatchObject({ overall: 100, cost: 100, security: 100, grade: 'A' });
  });

  it('deducts severity weights per finding with a floor of 0', () => {
    const score = computeScore([
      result('a', 'cost', 'medium', 2), // -10
      result('b', 'cost', 'low', 1), // -2
      result('c', 'security', 'critical', 5), // -125 -> floor 0
    ]);
    expect(score.cost).toBe(88);
    expect(score.security).toBe(0);
    expect(score.overall).toBe(44);
  });

  it('excludes skipped and errored rules but reports coverage', () => {
    const score = computeScore([
      result('a', 'cost', 'high', 0, 'skipped'),
      result('b', 'security', 'high', 1),
      result('c', 'security', 'high', 0, 'error'),
    ]);
    expect(score.cost).toBeNull();
    expect(score.security).toBe(90);
    expect(score.overall).toBe(90);
    expect(score.evaluatedRules).toBe(1);
    expect(score.totalRules).toBe(3);
  });
});

describe('gradeFor', () => {
  it.each([
    [100, 'A'],
    [90, 'A'],
    [89, 'B'],
    [75, 'B'],
    [60, 'C'],
    [40, 'D'],
    [39, 'F'],
  ])('%d -> %s', (score, grade) => {
    expect(gradeFor(score)).toBe(grade);
  });
});
