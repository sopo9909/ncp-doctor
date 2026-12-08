import type { Category, RuleStatus, Severity } from '../types.js';

export const SEVERITY_LABEL: Record<Severity, string> = {
  critical: 'CRITICAL',
  high: 'HIGH',
  medium: 'MEDIUM',
  low: 'LOW',
};

export const CATEGORY_LABEL: Record<Category, string> = { cost: '비용', security: '보안' };

export const STATUS_LABEL: Record<RuleStatus, string> = {
  pass: '통과',
  fail: '발견',
  skipped: '건너뜀',
  error: '오류',
};

export function formatScore(score: number | null): string {
  return score === null ? '-' : String(score);
}
