import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { clearRegisteredSecrets, createMockSession, runAudit, toMarkdown } from '@ncp-doctor/core';
import { run } from '../src/run.js';
import { buildSlackPayload, SLACK_MARKDOWN_LIMIT } from '../src/slack.js';

const WEBHOOK = 'https://hooks.slack.com/services/T000/B000/SECRETWEBHOOKTOKEN';

describe('buildSlackPayload', () => {
  it('wraps the markdown report in a markdown block with a score fallback text', async () => {
    const md = toMarkdown(await runAudit(createMockSession()));
    const payload = buildSlackPayload(md, { reportUrl: 'https://github.com/o/r/actions/runs/1' });
    expect(payload.text).toBe('ncp-doctor 점검 결과: 37/100 (F)');
    expect(payload.blocks).toHaveLength(1);
    expect(payload.blocks[0]!.type).toBe('markdown');
    expect(payload.blocks[0]!.text).toContain('acg-open-admin-port');
    expect(payload.blocks[0]!.text).toContain('[전체 리포트 보기](https://github.com/o/r/actions/runs/1)');
  });

  it('stays under the Slack markdown limit', () => {
    const huge = Array.from({ length: 2000 }, (_, i) => `| row ${i} | ${'x'.repeat(20)} |`).join('\n');
    const payload = buildSlackPayload(huge, { reportUrl: 'https://example.com/run' });
    expect(payload.blocks[0]!.text.length).toBeLessThanOrEqual(SLACK_MARKDOWN_LIMIT);
    expect(payload.blocks[0]!.text).toContain('일부만 표시');
    expect(payload.blocks[0]!.text).toContain('https://example.com/run');
  });
});

describe('ncp-doctor slack', () => {
  function reportFile() {
    const dir = mkdtempSync(join(tmpdir(), 'ncp-doctor-'));
    const file = join(dir, 'report.md');
    writeFileSync(file, '# ncp-doctor 점검 리포트\n\n| 종합 | **80** / 100 (B) |\n');
    return file;
  }

  async function cli(argv: string[], env: Record<string, string>, status = 200) {
    let stdout = '';
    let stderr = '';
    const calls: Array<{ url: string; body: string }> = [];
    const fakeFetch = (async (input: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(input), body: String(init?.body) });
      return new Response(status === 200 ? 'ok' : `invalid_token for ${WEBHOOK}`, { status });
    }) as typeof fetch;
    const code = await run(argv, { env, stdout: (s) => (stdout += s), stderr: (s) => (stderr += s), fetch: fakeFetch });
    clearRegisteredSecrets();
    return { code, stdout, stderr, calls };
  }

  it('posts the report to the webhook from SLACK_WEBHOOK_URL', async () => {
    const { code, calls } = await cli(['slack', reportFile()], { SLACK_WEBHOOK_URL: WEBHOOK });
    expect(code).toBe(0);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe(WEBHOOK);
    expect(JSON.parse(calls[0]!.body).text).toBe('ncp-doctor 점검 결과: 80/100 (B)');
  });

  it('requires a hooks.slack.com URL', async () => {
    const missing = await cli(['slack', reportFile()], {});
    expect(missing.code).toBe(2);
    const wrong = await cli(['slack', reportFile()], { SLACK_WEBHOOK_URL: 'https://evil.example.com/hook' });
    expect(wrong.code).toBe(2);
    expect(wrong.calls).toHaveLength(0);
  });

  it('does not print the webhook URL on failure', async () => {
    const { code, stdout, stderr } = await cli(['slack', reportFile()], { SLACK_WEBHOOK_URL: WEBHOOK }, 403);
    expect(code).toBe(2);
    expect(stdout + stderr).not.toContain('SECRETWEBHOOKTOKEN');
  });
});
