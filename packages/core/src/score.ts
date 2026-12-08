import type { Category, RuleResult, Score, Severity } from './types.js';

export const SEVERITY_WEIGHTS: Record<Severity, number> = { critical: 25, high: 10, medium: 5, low: 2 };

export function gradeFor(score: number): string {
  if (score >= 90) return 'A';
  if (score >= 75) return 'B';
  if (score >= 60) return 'C';
  if (score >= 40) return 'D';
  return 'F';
}

/** Each category starts at 100 and loses the severity weight of every finding; skipped/errored rules don't count. */
export function computeScore(results: RuleResult[]): Score {
  const evaluated = results.filter((r) => r.status === 'pass' || r.status === 'fail');

  const categoryScore = (category: Category): number | null => {
    const rules = evaluated.filter((r) => r.rule.category === category);
    if (rules.length === 0) return null;
    const penalty = rules.reduce((sum, r) => sum + r.findings.length * SEVERITY_WEIGHTS[r.rule.severity], 0);
    return Math.max(0, 100 - penalty);
  };

  const cost = categoryScore('cost');
  const security = categoryScore('security');
  const present = [cost, security].filter((s): s is number => s !== null);
  const overall = present.length > 0 ? Math.round(present.reduce((a, b) => a + b, 0) / present.length) : null;

  return {
    overall,
    cost,
    security,
    grade: overall === null ? 'N/A' : gradeFor(overall),
    evaluatedRules: evaluated.length,
    totalRules: results.length,
  };
}
