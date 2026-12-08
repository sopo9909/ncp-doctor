import { SEVERITIES, type AuditReport, type Finding } from '../types.js';
import { CATEGORY_LABEL, formatScore, SEVERITY_LABEL, STATUS_LABEL } from './labels.js';

const cell = (text: string | undefined) => (text ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');

export function resourceLabel(f: Pick<Finding, 'resourceId' | 'resourceName'>): string {
  return f.resourceName && f.resourceName !== f.resourceId ? `${f.resourceName} (${f.resourceId})` : f.resourceId;
}

export function toMarkdown(report: AuditReport): string {
  const { score } = report;
  const lines: string[] = ['# ncp-doctor 점검 리포트', ''];

  if (report.mock) lines.push('> 목업 데이터(`--mock`)로 만든 예시 리포트입니다. 실제 계정 상태가 아닙니다.', '');
  lines.push(
    `- 생성 시각: ${report.generatedAt}`,
    `- 리전: ${report.region}`,
    `- 평가한 규칙: ${score.evaluatedRules} / ${score.totalRules}`,
    '',
    '| 구분 | 점수 |',
    '| --- | --- |',
    `| 종합 | **${formatScore(score.overall)}** / 100 (${score.grade}) |`,
    `| 비용 | ${formatScore(score.cost)} / 100 |`,
    `| 보안 | ${formatScore(score.security)} / 100 |`,
    '',
  );

  const findings = report.results
    .flatMap((r) => r.findings)
    .sort((a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity));

  lines.push(`## 발견 사항 (${findings.length})`, '');
  if (findings.length === 0) {
    lines.push('발견된 문제가 없습니다.', '');
  } else {
    lines.push('| 심각도 | 분류 | 규칙 | 리소스 | 내용 |', '| --- | --- | --- | --- | --- |');
    for (const f of findings) {
      lines.push(
        `| ${SEVERITY_LABEL[f.severity]} | ${CATEGORY_LABEL[f.category]} | \`${f.ruleId}\` | ${cell(resourceLabel(f))} | ${cell(f.message)} |`,
      );
    }
    lines.push('');
  }

  const failed = report.results.filter((r) => r.status === 'fail');
  if (failed.length > 0) {
    lines.push('## 고치는 방법', '');
    for (const r of failed) {
      lines.push(
        `### \`${r.rule.id}\` — ${r.rule.title}`,
        '',
        `${SEVERITY_LABEL[r.rule.severity]} · ${CATEGORY_LABEL[r.rule.category]} · ${r.findings.length}건`,
        '',
        r.rule.description,
        '',
        r.rule.remediation,
        '',
      );
    }
  }

  const notRun = report.results.filter((r) => r.status === 'skipped' || r.status === 'error');
  if (notRun.length > 0) {
    lines.push('## 점검하지 못한 규칙', '');
    for (const r of notRun) lines.push(`- \`${r.rule.id}\` (${STATUS_LABEL[r.status]}): ${r.message ?? ''}`);
    lines.push('');
  }

  lines.push(`_ncp-doctor ${report.tool.version} · 읽기 전용 점검_`, '');
  return lines.join('\n');
}
