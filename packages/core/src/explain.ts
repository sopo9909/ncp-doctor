import { CATEGORY_LABEL, SEVERITY_LABEL } from './report/labels.js';
import { resourceLabel } from './report/markdown.js';
import { findRule } from './rules/index.js';
import type { AuditReport } from './types.js';

/**
 * Explains a rule (`public-bucket`) or a finding (`public-bucket/<resourceId>`).
 * Returns `null` when the id is unknown.
 */
export function explain(id: string, report?: AuditReport): string | null {
  const ruleId = id.split('/')[0] ?? id;
  const rule = findRule(ruleId);
  if (!rule) return null;

  const lines = [
    `## ${rule.id} — ${rule.title}`,
    '',
    `- 분류: ${CATEGORY_LABEL[rule.category]}`,
    `- 심각도: ${SEVERITY_LABEL[rule.severity]}`,
    '',
    '### 무엇이 문제인가',
    rule.description,
    '',
    '### 고치는 방법',
    rule.remediation,
  ];

  if (report) {
    const findings = report.results.flatMap((r) => r.findings).filter((f) => (id.includes('/') ? f.id === id : f.ruleId === rule.id));
    if (id.includes('/') && findings.length === 0) return null;
    if (findings.length > 0) {
      lines.push('', '### 발견된 리소스');
      for (const f of findings) {
        lines.push(`- ${resourceLabel(f)}: ${f.message}`);
        if (f.details) lines.push('  ```json', `  ${JSON.stringify(f.details)}`, '  ```');
      }
    }
  }
  return lines.join('\n');
}
