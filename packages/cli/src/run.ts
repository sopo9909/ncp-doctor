import { readFile } from 'node:fs/promises';
import { Command, CommanderError, InvalidArgumentError } from 'commander';
import {
  ALL_RULES,
  CATEGORIES,
  createSession,
  explain,
  isUnusableReport,
  MissingCredentialsError,
  runAudit,
  safeErrorMessage,
  toJson,
  toMarkdown,
  VERSION,
  type Category,
  type Env,
  type ObjectStorageReader,
} from '@ncp-doctor/core';
import { runInit } from './init.js';
import { buildSlackPayload, isSlackWebhookUrl, postToSlack } from './slack.js';
import { renderTable } from './table.js';
import { WELCOME } from './welcome.js';

export interface CliIo {
  env: Env;
  stdout: (text: string) => void;
  stderr: (text: string) => void;
  color?: boolean;
  progress?: boolean;
  cwd?: string;
  home?: string;
  fetch?: typeof fetch;
  objectStorage?: ObjectStorageReader;
  attempts?: number;
  retryDelayMs?: number;
}

class UsageError extends Error {}

interface AuditOptions {
  json?: boolean;
  markdown?: boolean;
  mock?: boolean;
  region?: string;
  category?: Category;
  rule?: string[];
  failUnder?: number;
}

function parseScore(value: string): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || n > 100) throw new InvalidArgumentError('0~100 사이 숫자여야 합니다.');
  return n;
}

function parseCategory(value: string): Category {
  if (!CATEGORIES.includes(value as Category)) throw new InvalidArgumentError(`${CATEGORIES.join(' | ')} 중 하나여야 합니다.`);
  return value as Category;
}

/** Runs the CLI and returns the process exit code (0 ok, 1 below --fail-under, 2 usage/config error). */
export async function run(argv: string[], io: CliIo): Promise<number> {
  if (argv.length === 0) {
    io.stdout(WELCOME);
    return 0;
  }

  let exitCode = 0;
  const program = new Command()
    .name('ncp-doctor')
    .description('Naver Cloud Platform 비용·보안 읽기 전용 점검 도구')
    .version(VERSION)
    .helpOption('-h, --help', '도움말을 표시합니다')
    .exitOverride()
    .configureOutput({ writeOut: io.stdout, writeErr: io.stderr });

  const sessionFor = (opts: { mock?: boolean; region?: string }) =>
    createSession({
      env: io.env,
      mock: opts.mock,
      region: opts.region,
      fetch: io.fetch,
      objectStorage: io.objectStorage,
      attempts: io.attempts,
      retryDelayMs: io.retryDelayMs,
    });

  async function withSession<T>(opts: { mock?: boolean; region?: string }, fn: (session: ReturnType<typeof sessionFor>) => Promise<T>): Promise<T> {
    const session = sessionFor(opts);
    try {
      return await fn(session);
    } finally {
      await session.transport.close?.();
    }
  }

  program
    .command('init')
    .description('~/.ncp-doctor/.env 와 ~/.cursor/mcp.json 을 만듭니다')
    .option('--force', '이미 있는 .env를 덮어씁니다')
    .action((opts: { force?: boolean }) => {
      runInit({ stdout: io.stdout, cwd: io.cwd, home: io.home }, { force: opts.force });
    });

  program
    .command('audit')
    .description('계정을 점검하고 점수와 발견 사항을 출력합니다 (쓰기 API는 호출하지 않습니다)')
    .option('--json', 'JSON으로 출력')
    .option('--markdown', '마크다운 리포트로 출력')
    .option('--mock', 'NCP 계정 없이 내장 목업 데이터로 실행 (NCP_DOCTOR_MOCK=1과 같음)')
    .option('--region <code>', 'NCP 리전 코드 (기본: NCP_REGION 또는 KR)')
    .option('--category <name>', 'cost 또는 security만 점검', parseCategory)
    .option('--rule <id...>', '특정 규칙만 점검')
    .option('--fail-under <score>', '종합 점수가 이 값보다 낮으면 종료 코드 1', parseScore)
    .action(async (opts: AuditOptions) => {
      if (opts.json && opts.markdown) throw new UsageError('--json과 --markdown은 함께 쓸 수 없습니다.');
      await withSession(opts, async (session) => {
        const report = await runAudit(
          { ...session, categories: opts.category ? [opts.category] : undefined, ruleIds: opts.rule },
          undefined,
          {
            onProgress: io.progress
              ? (event) => io.stderr(`\r점검 중 ${event.current}/${event.total}  ${event.ruleId}   `)
              : undefined,
          },
        );
        if (io.progress) io.stderr('\n');

        if (opts.json) io.stdout(`${toJson(report)}\n`);
        else if (opts.markdown) io.stdout(toMarkdown(report));
        else io.stdout(renderTable(report, { color: io.color ?? false }));

        if (report.authFailed) {
          io.stderr(
            'ncp-doctor: API 키가 거부되었습니다. 모든 규칙이 권한 부족으로 건너뛰어졌습니다. ' +
              '서브 계정의 조회 권한과 NCP_ACCESS_KEY를 확인하세요. (`ncp-doctor init`)\n',
          );
          exitCode = 2;
          return;
        }

        if (isUnusableReport(report.results)) {
          io.stderr(
            'ncp-doctor: 점검을 완료하지 못했습니다. 네트워크 또는 API 오류로 통과·실패를 판정한 규칙이 없습니다.\n',
          );
          exitCode = 2;
          return;
        }

        if (opts.failUnder !== undefined && (report.score.overall ?? 0) < opts.failUnder) {
          io.stderr(`종합 점수 ${report.score.overall ?? '-'}점이 기준 ${opts.failUnder}점보다 낮습니다.\n`);
          exitCode = 1;
        }
      });
    });

  program
    .command('explain')
    .argument('<id>', '규칙 id (예: public-bucket) 또는 발견 사항 id (예: public-bucket/my-bucket)')
    .description('규칙이나 발견 사항의 위험과 고치는 방법을 설명합니다')
    .option('--mock', '발견 사항 id를 목업 데이터에서 찾기')
    .option('--region <code>', 'NCP 리전 코드')
    .action(async (id: string, opts: { mock?: boolean; region?: string }) => {
      const report = id.includes('/') ? await withSession(opts, (session) => runAudit(session)) : undefined;
      const text = explain(id, report);
      if (!text) throw new UsageError(`알 수 없는 id: ${id}\n사용 가능한 규칙: ${ALL_RULES.map((r) => r.id).join(', ')}`);
      io.stdout(`${text}\n`);
    });

  program
    .command('slack')
    .argument('<file>', '보낼 마크다운 리포트 파일 (audit --markdown 결과)')
    .description('마크다운 리포트를 SLACK_WEBHOOK_URL 환경 변수의 Slack Incoming Webhook으로 보냅니다')
    .option('--report-url <url>', '메시지 끝에 붙일 전체 리포트 링크 (예: GitHub Actions 실행 페이지)')
    .action(async (file: string, opts: { reportUrl?: string }) => {
      const webhook = io.env.SLACK_WEBHOOK_URL?.trim();
      if (!webhook) throw new UsageError('SLACK_WEBHOOK_URL 환경 변수가 없습니다.');
      if (!isSlackWebhookUrl(webhook)) throw new UsageError('SLACK_WEBHOOK_URL은 https://hooks.slack.com/ 주소여야 합니다.');
      const markdown = await readFile(file, 'utf8');
      await postToSlack(webhook, buildSlackPayload(markdown, { reportUrl: opts.reportUrl }), io.fetch);
      io.stderr('Slack으로 리포트를 보냈습니다.\n');
    });

  program
    .command('rules')
    .description('점검 규칙 목록을 출력합니다')
    .action(() => {
      for (const r of ALL_RULES) io.stdout(`${r.id.padEnd(26)} ${r.category.padEnd(9)} ${r.severity.padEnd(9)} ${r.title}\n`);
    });

  program
    .command('mcp')
    .description('MCP 서버를 stdio로 실행합니다 (Claude Desktop · Cursor가 붙는 프로세스)')
    .action(async () => {
      const { startStdio } = await import('ncp-doctor-mcp/stdio');
      await startStdio(io.env);
    });

  try {
    await program.parseAsync(argv, { from: 'user' });
    return exitCode;
  } catch (error) {
    if (error instanceof CommanderError) return error.exitCode === 0 ? 0 : 2;
    if (error instanceof MissingCredentialsError || error instanceof UsageError) {
      io.stderr(`ncp-doctor: ${error.message}\n`);
      return 2;
    }
    io.stderr(`ncp-doctor: ${safeErrorMessage(error)}\n`);
    return 2;
  }
}
