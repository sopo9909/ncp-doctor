import { NcpApiError, redact, registerSecret } from '@ncp-doctor/core';

/** Slack allows 12,000 characters across all markdown blocks in one payload. */
export const SLACK_MARKDOWN_LIMIT = 12_000;

export interface SlackPayload {
  text: string;
  blocks: Array<{ type: 'markdown'; text: string }>;
}

export function buildSlackPayload(markdown: string, options: { reportUrl?: string } = {}): SlackPayload {
  const scoreLine = markdown.match(/\| 종합 \| \*\*(.+?)\*\* \/ 100 \((.+?)\) \|/);
  const text = scoreLine ? `ncp-doctor 점검 결과: ${scoreLine[1]}/100 (${scoreLine[2]})` : 'ncp-doctor 점검 리포트';

  const footer = options.reportUrl ? `\n\n[전체 리포트 보기](${options.reportUrl})` : '';
  let body = markdown.trim();
  const budget = SLACK_MARKDOWN_LIMIT - footer.length - 100;
  if (body.length > budget) {
    const cut = body.lastIndexOf('\n', budget);
    body = `${body.slice(0, cut > 0 ? cut : budget)}\n\n_…리포트가 길어 일부만 표시했습니다._`;
  }
  return { text, blocks: [{ type: 'markdown', text: body + footer }] };
}

export function isSlackWebhookUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === 'hooks.slack.com';
  } catch {
    return false;
  }
}

export async function postToSlack(webhookUrl: string, payload: SlackPayload, fetchImpl: typeof fetch = fetch): Promise<void> {
  registerSecret(webhookUrl);
  const response = await fetchImpl(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    const detail = redact((await response.text()).slice(0, 200));
    throw new NcpApiError(response.status, `Slack 웹훅 전송 실패: ${detail}`);
  }
}
