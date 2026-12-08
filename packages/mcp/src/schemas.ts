import { z } from 'zod';
import { CATEGORIES } from '@ncp-doctor/core';

export const commonInput = {
  mock: z.boolean().optional().describe('true면 NCP 계정 없이 내장 목업 데이터로 실행합니다.'),
  region: z.string().optional().describe('NCP 리전 코드 (기본: NCP_REGION 또는 KR)'),
};

export const scoreSchema = z.object({
  overall: z.number().nullable(),
  cost: z.number().nullable(),
  security: z.number().nullable(),
  grade: z.string(),
  evaluatedRules: z.number(),
  totalRules: z.number(),
});

export const compactReportSchema = z.object({
  generatedAt: z.string(),
  region: z.string(),
  mock: z.boolean(),
  authFailed: z.boolean(),
  score: scoreSchema,
  findings: z.number(),
  bySeverity: z.object({
    critical: z.number(),
    high: z.number(),
    medium: z.number(),
    low: z.number(),
  }),
  items: z.array(
    z.object({
      id: z.string(),
      ruleId: z.string(),
      severity: z.enum(['critical', 'high', 'medium', 'low']),
      category: z.enum(['cost', 'security']),
      resource: z.string(),
      message: z.string(),
    }),
  ),
  skipped: z.array(
    z.object({
      id: z.string(),
      status: z.enum(['pass', 'fail', 'skipped', 'error']),
      message: z.string().optional(),
    }),
  ),
});

export const costSummarySchema = z.object({
  previousMonth: z.string(),
  currentMonth: z.string(),
  currency: z.literal('KRW'),
  totalPrevious: z.number(),
  totalCurrent: z.number(),
  items: z.array(
    z.object({
      code: z.string(),
      name: z.string(),
      previous: z.number(),
      current: z.number(),
      delta: z.number(),
      changePercent: z.number().nullable(),
    }),
  ),
});

export const explainSchema = z.object({
  id: z.string(),
  found: z.boolean(),
  text: z.string(),
});

export const auditInput = {
  ...commonInput,
  category: z.enum(CATEGORIES as [string, ...string[]]).optional().describe('cost 또는 security만 점검'),
  rules: z.array(z.string()).optional().describe('특정 규칙 id만 점검'),
  format: z.enum(['json', 'markdown']).optional().describe('텍스트 형식. structuredContent는 항상 JSON입니다.'),
};
