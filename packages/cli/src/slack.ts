import { NcpApiError, redact, registerSecret } from '@ncp-doctor/core';

/** Incoming Webhooks reject `type: markdown` blocks (HTTP 500). Use `text` only. Slack caps it at 40,000. */
export const SLACK_TEXT_LIMIT = 40_000;
/** @deprecated Use SLACK_TEXT_LIMIT. Incoming Webhooks do not support markdown blocks. */
export const SLACK_MARKDOWN_LIMIT = SLACK_TEXT_LIMIT;

export interface SlackPayload {
  text: string;
}

export function buildSlackPayload(markdown: string, options: { reportUrl?: string } = {}): SlackPayload {
  const scoreLine = markdown.match(/\| 종합 \| \*\*(.+?)\*\* \/ 100 \((.+?)\) \|/);
  const headline = scoreLine ? `ncp-doctor 점검 결과: ${scoreLine[1]}/100 (${scoreLine[2]})` : 'ncp-doctor 점검 리포트';
  const footer = options.reportUrl ? `\n\n전체 리포트: ${options.reportUrl}` : '';
  const sep = '\n\n';
  const notice = '\n\n…리포트가 길어 일부만 표시했습니다.';
  const budget = Math.max(0, SLACK_TEXT_LIMIT - headline.length - sep.length - footer.length);
  let body = markdown.trim();
  if (body.length > budget) {
    const keep = Math.max(0, budget - notice.length);
    const cut = body.lastIndexOf('\n', keep);
    body = `${body.slice(0, cut > 0 ? cut : keep)}${notice}`;
  }
  return { text: `${headline}${sep}${body}${footer}` };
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
