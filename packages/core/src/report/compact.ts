import type { AuditReport, Finding, RuleResult, RuleStatus, Severity } from '../types.js';
import { resourceLabel } from './markdown.js';

export interface CompactFinding {
  id: string;
  ruleId: string;
  severity: Severity;
  category: Finding['category'];
  resource: string;
  message: string;
}

export interface CompactSkipped {
  id: string;
  status: RuleStatus;
  message?: string;
}

export interface CompactReport {
  generatedAt: string;
  region: string;
  mock: boolean;
  authFailed: boolean;
  score: AuditReport['score'];
  findings: number;
  bySeverity: AuditReport['summary']['bySeverity'];
  items: CompactFinding[];
  skipped: CompactSkipped[];
}

export function compactReport(report: AuditReport): CompactReport {
  return {
    generatedAt: report.generatedAt,
    region: report.region,
    mock: report.mock,
    authFailed: report.authFailed,
    score: report.score,
    findings: report.summary.findings,
    bySeverity: report.summary.bySeverity,
    items: report.results.flatMap((r) => r.findings.map(compactFinding)),
    skipped: report.results
      .filter((r) => r.status === 'skipped' || r.status === 'error')
      .map((r) => ({ id: r.rule.id, status: r.status, message: r.message })),
  };
}

export function compactFinding(finding: Finding): CompactFinding {
  return {
    id: finding.id,
    ruleId: finding.ruleId,
    severity: finding.severity,
    category: finding.category,
    resource: resourceLabel(finding),
    message: finding.message,
  };
}

export function compactRule(result: RuleResult) {
  return {
    id: result.rule.id,
    title: result.rule.title,
    category: result.rule.category,
    severity: result.rule.severity,
    status: result.status,
    findings: result.findings.length,
  };
}
