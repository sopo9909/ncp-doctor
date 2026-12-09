import { McpServer, ResourceTemplate } from '@modelcontextprotocol/sdk/server/mcp.js';
import { completable } from '@modelcontextprotocol/sdk/server/completable.js';
import { z } from 'zod';
import {
  ALL_RULES,
  compactReport,
  costSummary,
  createSession,
  explain,
  isMockEnabled,
  isUnusableReport,
  runAudit,
  safeErrorMessage,
  SETUP_MARKDOWN,
  toMarkdown,
  VERSION,
  type AuditReport,
  type Category,
  type Env,
} from '@ncp-doctor/core';
import { auditInput, commonInput, compactReportSchema, costSummarySchema, explainSchema } from './schemas.js';

export interface ServerOptions {
  env?: Env;
  fetch?: typeof fetch;
  attempts?: number;
  retryDelayMs?: number;
}

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true } as const;

const INSTRUCTIONS = `ncp-doctor는 Naver Cloud Platform 계정을 읽기 전용으로 점검합니다. 쓰기 API는 절대 호출하지 않습니다.

워크플로:
1. 키가 없으면 mock:true로 ncp_audit를 호출하거나, ncp-doctor://setup 을 읽고 사용자에게 \`ncp-doctor init\`을 안내하세요. 채팅에 키를 붙여 넣으라고 하지 마세요.
2. ncp_audit → 심각도가 높은 항목은 ncp_explain_finding.
3. 규칙 카탈로그는 리소스 ncp-doctor://rules.
4. ncp_cost_summary는 마감된 최근 두 달의 서비스별 비용입니다.

인증: NCP_ACCESS_KEY / NCP_SECRET_KEY 환경 변수 또는 ~/.ncp-doctor/.env 만 사용합니다.`;

function failure(error: unknown) {
  return {
    content: [{ type: 'text' as const, text: `ncp-doctor 오류: ${safeErrorMessage(error)}` }],
    isError: true as const,
  };
}

function asStructured(value: object): Record<string, unknown> {
  return value as Record<string, unknown>;
}

function ok(text: string, structuredContent: object) {
  return { content: [{ type: 'text' as const, text }], structuredContent: asStructured(structuredContent) };
}

export function createServer(options: ServerOptions = {}): McpServer {
  const env = options.env ?? process.env;
  const server = new McpServer(
    {
      name: 'ncp-doctor',
      version: VERSION,
      title: 'ncp-doctor',
      description: 'Naver Cloud Platform 비용·보안 읽기 전용 점검',
      websiteUrl: 'https://github.com/sopo9909/ncp-doctor',
    },
    { instructions: INSTRUCTIONS },
  );

  let lastReport: AuditReport | undefined;
  let lastReportContext: { mock: boolean; region: string } | undefined;

  const session = (input: { mock?: boolean; region?: string }) =>
    createSession({
      env,
      mock: input.mock,
      region: input.region,
      fetch: options.fetch,
      attempts: options.attempts,
      retryDelayMs: options.retryDelayMs,
    });

  async function withSession<T>(input: { mock?: boolean; region?: string }, fn: (s: ReturnType<typeof session>) => Promise<T>): Promise<T> {
    const s = session(input);
    try {
      return await fn(s);
    } finally {
      await s.transport.close?.();
    }
  }

  const requestedContext = (input: { mock?: boolean; region?: string }) => ({
    mock: input.mock ?? isMockEnabled(env),
    region: (input.region ?? env.NCP_REGION ?? 'KR').toUpperCase(),
  });

  const lastReportMatches = (input: { mock?: boolean; region?: string }) => {
    if (!lastReport || !lastReportContext) return false;
    const requested = requestedContext(input);
    return requested.mock === lastReportContext.mock && requested.region === lastReportContext.region;
  };

  const ruleIds = () => ALL_RULES.map((r) => r.id);
  const completeRuleId = (value: string) => ruleIds().filter((id) => id.startsWith(value));

  server.registerResource(
    'setup',
    'ncp-doctor://setup',
    { title: '시작 가이드', description: '키 발급과 Cursor·Claude 연결', mimeType: 'text/markdown' },
    async (uri) => ({ contents: [{ uri: uri.href, mimeType: 'text/markdown', text: SETUP_MARKDOWN }] }),
  );

  server.registerResource(
    'rules',
    'ncp-doctor://rules',
    { title: '점검 규칙', description: 'id·심각도·설명·고치는 방법', mimeType: 'application/json' },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: 'application/json',
          text: JSON.stringify(
            ALL_RULES.map((r) => ({
              id: r.id,
              category: r.category,
              severity: r.severity,
              title: r.title,
              description: r.description,
              remediation: r.remediation,
            })),
            null,
            2,
          ),
        },
      ],
    }),
  );

  server.registerResource(
    'latest-report',
    'ncp-doctor://report/latest',
    { title: '마지막 점검 리포트', description: '이번 세션에서 ncp_audit가 만든 마크다운', mimeType: 'text/markdown' },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: 'text/markdown',
          text: lastReport ? toMarkdown(lastReport) : '아직 점검 결과가 없습니다. 먼저 ncp_audit를 호출하세요.',
        },
      ],
    }),
  );

  server.registerResource(
    'finding',
    new ResourceTemplate('ncp-doctor://finding/{id}', {
      list: async () => ({
        resources: (lastReport?.results.flatMap((r) => r.findings) ?? []).map((f) => ({
          uri: `ncp-doctor://finding/${encodeURIComponent(f.id)}`,
          name: f.id,
          mimeType: 'text/markdown',
        })),
      }),
      complete: {
        id: (value) =>
          (lastReport?.results.flatMap((r) => r.findings).map((f) => f.id) ?? ruleIds()).filter((id) =>
            id.startsWith(String(value)),
          ),
      },
    }),
    { title: '발견 사항', description: '규칙 또는 발견 사항 id의 설명', mimeType: 'text/markdown' },
    async (uri, { id }) => {
      const raw = decodeURIComponent(String(id));
      const text = explain(raw, lastReport) ?? `알 수 없는 id: ${raw}`;
      return { contents: [{ uri: uri.href, mimeType: 'text/markdown', text }] };
    },
  );

  server.registerPrompt(
    'audit-ncp-account',
    {
      title: 'NCP 계정 점검',
      description: '읽기 전용으로 비용 낭비와 보안 위험을 점검하고, 점수와 고치는 방법을 요약합니다.',
      argsSchema: {
        mock: z.string().optional().describe('true면 목업 데이터로 점검'),
      },
    },
    ({ mock }) => ({
      messages: [
        {
          role: 'user' as const,
          content: {
            type: 'text' as const,
            text:
              'ncp-doctor MCP로 내 Naver Cloud Platform 계정을 읽기 전용 점검해 주세요. ' +
              (mock === 'true'
                ? 'mock=true로 ncp_audit를 호출하세요. '
                : 'ncp_audit를 호출하세요. 키가 없으면 ncp-doctor://setup을 읽고 init을 안내하세요. ') +
              'CRITICAL/HIGH부터 설명하고, 키를 채팅에 달라고 하지 마세요.',
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    'fix-critical-findings',
    {
      title: '치명적 발견 사항 고치기',
      description: '마지막 점검의 CRITICAL·HIGH 항목만 골라 고치는 순서를 알려 줍니다.',
    },
    () => ({
      messages: [
        {
          role: 'user' as const,
          content: {
            type: 'text' as const,
            text:
              'ncp-doctor://report/latest 와 ncp_explain_finding으로 CRITICAL·HIGH만 정리해, ' +
              '오늘 바로 할 수 있는 조치 순서로 알려 주세요. 쓰기는 직접 하지 말고 콘솔에서 할 일을 적으세요.',
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    'explain-ncp-finding',
    {
      title: '발견 사항 설명',
      description: '규칙 id 또는 발견 사항 id의 위험과 고치는 방법',
      argsSchema: {
        id: completable(z.string().describe('규칙 id 또는 finding id'), completeRuleId),
      },
    },
    ({ id }) => ({
      messages: [
        {
          role: 'user' as const,
          content: { type: 'text' as const, text: `ncp_explain_finding으로 ${id}를 설명하고, 관련 리소스가 있으면 함께 보여 주세요.` },
        },
      ],
    }),
  );

  server.registerTool(
    'ncp_cost_summary',
    {
      title: 'NCP 서비스별 비용 요약',
      description:
        '마감된 최근 두 달의 Naver Cloud Platform 서비스별 이용 금액(KRW)과 전월 대비 증감을 돌려줍니다. 읽기 전용 Billing API만 호출합니다.',
      inputSchema: commonInput,
      outputSchema: costSummarySchema,
      annotations: READ_ONLY,
    },
    async (input) => {
      try {
        const summary = await withSession(input, (s) => costSummary(s));
        const text =
          `${summary.previousMonth} ${summary.totalPrevious.toLocaleString('ko-KR')}원 → ` +
          `${summary.currentMonth} ${summary.totalCurrent.toLocaleString('ko-KR')}원\n` +
          summary.items
            .slice(0, 8)
            .map((i) => `- ${i.name}: ${i.previous.toLocaleString('ko-KR')} → ${i.current.toLocaleString('ko-KR')}`)
            .join('\n');
        return ok(text, summary);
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
        `규칙: ${ruleIds().join(', ')}`,
      inputSchema: auditInput,
      outputSchema: compactReportSchema,
      annotations: READ_ONLY,
    },
    async (input, extra) => {
      try {
        const token = extra._meta?.progressToken;
        const report = await withSession(input, (s) =>
          runAudit(
            {
              ...s,
              categories: input.category ? [input.category as Category] : undefined,
              ruleIds: input.rules,
            },
            undefined,
            {
              onProgress: async (event) => {
                if (token === undefined) return;
                await extra.sendNotification({
                  method: 'notifications/progress',
                  params: { progressToken: token, progress: event.current, total: event.total, message: event.ruleId },
                });
              },
            },
          ),
        );
        lastReport = report;
        lastReportContext = { mock: report.mock, region: report.region };
        if (server.isConnected()) server.sendResourceListChanged();
        const compact = compactReport(report);
        if (report.authFailed) {
          return {
            content: [
              {
                type: 'text' as const,
                text: 'API 키가 거부되었습니다. 모든 규칙이 권한 부족으로 건너뛰어졌습니다. ncp-doctor://setup 을 읽고 키·권한을 확인하세요.',
              },
            ],
            structuredContent: asStructured(compact),
            isError: true,
          };
        }
        if (isUnusableReport(report.results)) {
          return {
            content: [
              {
                type: 'text' as const,
                text: '점검을 완료하지 못했습니다. 네트워크 또는 API 오류로 통과·실패를 판정한 규칙이 없습니다.',
              },
            ],
            structuredContent: asStructured(compact),
            isError: true,
          };
        }
        const text = input.format === 'json' ? JSON.stringify(compact, null, 2) : toMarkdown(report);
        return ok(text, compact);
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
        id: completable(z.string().describe('규칙 id 또는 발견 사항 id'), (value) => {
          const fromReport = lastReport?.results.flatMap((r) => r.findings).map((f) => f.id) ?? [];
          return [...new Set([...fromReport, ...ruleIds()])].filter((id) => id.startsWith(value));
        }),
      },
      outputSchema: explainSchema,
      annotations: READ_ONLY,
    },
    async (input) => {
      try {
        let report: AuditReport | undefined = lastReportMatches(input) ? lastReport : undefined;
        if (input.id.includes('/') && !report?.results.some((r) => r.findings.some((f) => f.id === input.id))) {
          report = await withSession(input, (s) => runAudit(s));
          lastReport = report;
          lastReportContext = { mock: report.mock, region: report.region };
        }
        const text = explain(input.id, report);
        if (!text) {
          const payload = { id: input.id, found: false, text: `알 수 없는 id: ${input.id}. 규칙: ${ruleIds().join(', ')}` };
          return { content: [{ type: 'text' as const, text: payload.text }], structuredContent: asStructured(payload), isError: true };
        }
        return ok(text, { id: input.id, found: true, text });
      } catch (error) {
        return failure(error);
      }
    },
  );

  return server;
}
