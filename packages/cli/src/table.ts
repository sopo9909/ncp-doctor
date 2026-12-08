import Table from 'cli-table3';
import { createColors } from 'picocolors';
import {
  CATEGORY_LABEL,
  resourceLabel,
  SEVERITIES,
  SEVERITY_LABEL,
  STATUS_LABEL,
  type AuditReport,
  type RuleStatus,
  type Severity,
} from '@ncp-doctor/core';

export function renderTable(report: AuditReport, options: { color: boolean }): string {
  const c = createColors(options.color);
  const severityColor: Record<Severity, (s: string) => string> = {
    critical: (s) => c.bold(c.red(s)),
    high: c.red,
    medium: c.yellow,
    low: c.cyan,
  };
  const statusColor: Record<RuleStatus, (s: string) => string> = {
    pass: c.green,
    fail: c.red,
    skipped: c.yellow,
    error: c.magenta,
  };
  const scoreColor = (score: number | null) =>
    score === null ? c.dim('-') : (score >= 75 ? c.green : score >= 40 ? c.yellow : c.red)(String(score));

  const out: string[] = [];
  out.push(
    `${c.bold('ncp-doctor')} ${report.tool.version} · 리전 ${report.region} · ${report.generatedAt}` +
      (report.mock ? c.yellow('  [목업 데이터 --mock]') : ''),
    '',
  );

  const rules = new Table({ head: ['상태', '규칙', '분류', '심각도', '건수'], style: { head: [], border: [] } });
  for (const r of report.results) {
    rules.push([
      statusColor[r.status](STATUS_LABEL[r.status]),
      `${r.rule.id}\n${c.dim(r.rule.title)}`,
      CATEGORY_LABEL[r.rule.category],
      severityColor[r.rule.severity](SEVERITY_LABEL[r.rule.severity]),
      r.status === 'fail' ? String(r.findings.length) : r.status === 'pass' ? '0' : c.dim('-'),
    ]);
  }
  out.push(rules.toString(), '');

  const findings = report.results
    .flatMap((r) => r.findings)
    .sort((a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity));
  if (findings.length > 0) {
    const table = new Table({
      head: ['심각도', '규칙', '리소스', '내용'],
      colWidths: [10, 26, 30, 52],
      wordWrap: true,
      style: { head: [], border: [] },
    });
    for (const f of findings) {
      table.push([severityColor[f.severity](SEVERITY_LABEL[f.severity]), f.ruleId, resourceLabel(f), f.message]);
    }
    out.push(c.bold(`발견 사항 ${findings.length}건`), table.toString(), '');
  }

  for (const r of report.results.filter((x) => x.status === 'skipped' || x.status === 'error')) {
    out.push(statusColor[r.status](`! ${r.rule.id} ${STATUS_LABEL[r.status]}: ${r.message ?? ''}`));
  }

  const { score } = report;
  out.push(
    '',
    `${c.bold('종합 점수')} ${scoreColor(score.overall)}/100 (${score.grade})  ·  비용 ${scoreColor(score.cost)}  ·  보안 ${scoreColor(score.security)}  ·  평가 규칙 ${score.evaluatedRules}/${score.totalRules}`,
    c.dim(`고치는 방법 보기: ncp-doctor explain <규칙 id>${report.mock ? ' --mock' : ''}   ·   리포트 저장: --markdown, --json`),
    '',
  );
  return out.join('\n');
}
