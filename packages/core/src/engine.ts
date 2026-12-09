import { NcpPermissionError } from './client/errors.js';
import { NcpCollector } from './collector.js';
import { DEFAULT_CONFIG } from './config.js';
import { safeErrorMessage } from './redact.js';
import { ALL_RULES } from './rules/index.js';
import { computeScore } from './score.js';
import type { AuditSession } from './session.js';
import type {
  AuditProgress,
  AuditReport,
  Finding,
  Rule,
  RuleContext,
  RuleMeta,
  RuleResult,
  RuleStatus,
  Severity,
} from './types.js';
import { VERSION } from './version.js';

export function ruleMeta(rule: Rule): RuleMeta {
  const { id, category, severity, title, description, remediation } = rule;
  return { id, category, severity, title, description, remediation };
}

export function selectRules(session: Pick<AuditSession, 'categories' | 'ruleIds'>, rules: readonly Rule[] = ALL_RULES): Rule[] {
  if (session.ruleIds?.length) {
    const unknown = session.ruleIds.filter((id) => !rules.some((r) => r.id === id));
    if (unknown.length > 0) throw new Error(`알 수 없는 규칙 id: ${unknown.join(', ')}`);
  }
  return rules.filter(
    (r) =>
      (!session.categories?.length || session.categories.includes(r.category)) &&
      (!session.ruleIds?.length || session.ruleIds.includes(r.id)),
  );
}

export interface RunAuditOptions {
  onProgress?: (event: AuditProgress) => void | Promise<void>;
}

export async function runAudit(
  session: AuditSession,
  rules: readonly Rule[] = ALL_RULES,
  options: RunAuditOptions = {},
): Promise<AuditReport> {
  const ctx: RuleContext = {
    collector: new NcpCollector(session.transport, { region: session.region, now: session.now }),
    config: { ...DEFAULT_CONFIG, ...session.config },
    now: session.now,
    region: session.region,
    matchesCallerAccessKey: session.matchesCallerAccessKey,
  };

  const selected = selectRules(session, rules);
  const results: RuleResult[] = [];
  for (let i = 0; i < selected.length; i++) {
    const rule = selected[i]!;
    await options.onProgress?.({ current: i + 1, total: selected.length, ruleId: rule.id });
    results.push(await runRule(rule, ctx));
  }

  const bySeverity: Record<Severity, number> = { critical: 0, high: 0, medium: 0, low: 0 };
  const byStatus: Record<RuleStatus, number> = { pass: 0, fail: 0, skipped: 0, error: 0 };
  for (const r of results) {
    byStatus[r.status]++;
    for (const f of r.findings) bySeverity[f.severity]++;
  }

  return {
    schemaVersion: 1,
    tool: { name: 'ncp-doctor', version: VERSION },
    generatedAt: session.now.toISOString(),
    region: session.region,
    mock: session.mock,
    authFailed: isAuthFailure(results),
    score: computeScore(results),
    summary: { findings: results.reduce((n, r) => n + r.findings.length, 0), bySeverity, byStatus },
    results,
  };
}

async function runRule(rule: Rule, ctx: RuleContext): Promise<RuleResult> {
  const meta = ruleMeta(rule);
  try {
    const findings: Finding[] = (await rule.check(ctx)).map((f) => ({
      ...f,
      id: `${rule.id}/${f.resourceId}`,
      ruleId: rule.id,
      category: rule.category,
      severity: rule.severity,
    }));
    return { rule: meta, status: findings.length > 0 ? 'fail' : 'pass', findings };
  } catch (error) {
    if (error instanceof NcpPermissionError) {
      return {
        rule: meta,
        status: 'skipped',
        findings: [],
        message: `권한 부족으로 건너뜀 — 서브 계정에 조회 권한을 추가하세요. (${safeErrorMessage(error)})`,
      };
    }
    return { rule: meta, status: 'error', findings: [], message: safeErrorMessage(error) };
  }
}

/** Every rule was skipped for 401/403 — treat as a bad or under-privileged key, not a clean bill of health. */
export function isAuthFailure(results: RuleResult[]): boolean {
  return results.length > 0 && results.every((r) => r.status === 'skipped');
}

/** No pass/fail rules ran — overall is null (all-error, all-skipped, or a mix of the two). */
export function isUnusableReport(results: RuleResult[]): boolean {
  return computeScore(results).overall === null;
}
