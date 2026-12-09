import type { NcpCollector } from './collector.js';
import type { AuditConfig } from './config.js';

export type Severity = 'critical' | 'high' | 'medium' | 'low';
export type Category = 'cost' | 'security';

export const SEVERITIES: readonly Severity[] = ['critical', 'high', 'medium', 'low'];
export const CATEGORIES: readonly Category[] = ['cost', 'security'];

export interface RuleMeta {
  id: string;
  category: Category;
  severity: Severity;
  title: string;
  description: string;
  remediation: string;
}

export interface FindingInput {
  resourceId: string;
  resourceName?: string;
  message: string;
  details?: Record<string, unknown>;
}

export interface Finding extends FindingInput {
  id: string;
  ruleId: string;
  category: Category;
  severity: Severity;
}

export interface RuleContext {
  collector: NcpCollector;
  config: AuditConfig;
  now: Date;
  region: string;
  matchesCallerAccessKey(accessKey: string): boolean;
}

export interface Rule extends RuleMeta {
  check(ctx: RuleContext): Promise<FindingInput[]>;
}

export type RuleStatus = 'pass' | 'fail' | 'skipped' | 'error';

export interface RuleResult {
  rule: RuleMeta;
  status: RuleStatus;
  findings: Finding[];
  message?: string;
}

export interface Score {
  overall: number | null;
  cost: number | null;
  security: number | null;
  grade: string;
  evaluatedRules: number;
  totalRules: number;
}

export interface AuditProgress {
  current: number;
  total: number;
  ruleId: string;
}

export interface AuditReport {
  schemaVersion: 1;
  tool: { name: 'ncp-doctor'; version: string };
  generatedAt: string;
  region: string;
  mock: boolean;
  /** True when every rule was skipped for 401/403 — the key is missing permission or invalid. */
  authFailed: boolean;
  score: Score;
  summary: {
    findings: number;
    bySeverity: Record<Severity, number>;
    byStatus: Record<RuleStatus, number>;
  };
  results: RuleResult[];
}
