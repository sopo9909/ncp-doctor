import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  ALL_RULES,
  CATEGORIES,
  costSummary,
  createSession,
  explain,
  runAudit,
  safeErrorMessage,
  toJson,
  toMarkdown,
  VERSION,
  type AuditReport,
  type Env,
} from '@ncp-doctor/core';

export interface ServerOptions {
  env?: Env;
  fetch?: typeof fetch;
}

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true } as const;

const text = (value: string) => ({ content: [{ type: 'text' as const, text: value }] });
const failure = (error: unknown) => ({
  content: [{ type: 'text' as const, text: `ncp-doctor 오류: ${safeErrorMessage(error)}` }],
  isError: true,
});

const commonInput = {
  mock: z.boolean().optional().describe('true면 NCP 계정 없이 내장 목업 데이터로 실행합니다.'),
  region: z.string().optional().describe('NCP 리전 코드 (기본: NCP_REGION 또는 KR)'),
};

export function createServer(options: ServerOptions = {}): McpServer {
  const env = options.env ?? process.env;
  const server = new McpServer({ name: 'ncp-doctor', version: VERSION });
  let lastReport: AuditReport | undefined;

  const session = (input: { mock?: boolean; region?: string }) =>
    createSession({ env, mock: input.mock, region: input.region, fetch: options.fetch });

  server.registerTool(
    'ncp_cost_summary',
    {
      title: 'NCP 서비스별 비용 요약',
      description:
        '마감된 최근 두 달의 Naver Cloud Platform 서비스별 이용 금액(KRW)과 전월 대비 증감을 돌려줍니다. 읽기 전용 Billing API만 호출합니다.',
      inputSchema: commonInput,
      annotations: READ_ONLY,
    },
    async (input) => {
      try {
        return text(JSON.stringify(await costSummary(session(input)), null, 2));
      } catch (error) {
        return failure(error);
      }
    },
  );

  server.registerTool(
    'ncp_audit',
    {
      title: 'NCP 비용·보안 점검',
      description:
        'NCP 계정을 읽기 전용으로 점검해 비용 낭비와 보안 위험, 점수(0~100), 고치는 방법을 돌려줍니다. ' +
        `규칙: ${ALL_RULES.map((r) => r.id).join(', ')}`,
      inputSchema: {
        ...commonInput,
        category: z.enum(CATEGORIES as [string, ...string[]]).optional().describe('cost 또는 security만 점검'),
        rules: z.array(z.string()).optional().describe('특정 규칙 id만 점검'),
        format: z.enum(['json', 'markdown']).optional().describe('결과 형식 (기본 json)'),
      },
      annotations: READ_ONLY,
    },
    async (input) => {
      try {
        const report = await runAudit({
          ...session(input),
          categories: input.category ? [input.category as (typeof CATEGORIES)[number]] : undefined,
          ruleIds: input.rules,
        });
        lastReport = report;
        return text(input.format === 'markdown' ? toMarkdown(report) : toJson(report));
      } catch (error) {
        return failure(error);
      }
    },
  );

  server.registerTool(
    'ncp_explain_finding',
    {
      title: '발견 사항 설명',
      description:
        '규칙 id(예: public-bucket) 또는 ncp_audit 결과의 발견 사항 id(예: public-bucket/my-bucket)에 대해 위험과 고치는 방법을 설명합니다.',
      inputSchema: {
        ...commonInput,
        id: z.string().describe('규칙 id 또는 발견 사항 id'),
      },
      annotations: READ_ONLY,
    },
    async (input) => {
      try {
        let report: AuditReport | undefined;
        if (input.id.includes('/')) {
          report = lastReport?.results.some((r) => r.findings.some((f) => f.id === input.id))
            ? lastReport
            : await runAudit(session(input));
        }
        const explanation = explain(input.id, report);
        if (!explanation) {
          return failure(new Error(`알 수 없는 id: ${input.id}. 사용 가능한 규칙: ${ALL_RULES.map((r) => r.id).join(', ')}`));
        }
        return text(explanation);
      } catch (error) {
        return failure(error);
      }
    },
  );

  return server;
}
