import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createServer } from '../src/server.js';

type TextResult = { content: Array<{ type: string; text: string }>; isError?: boolean };

let client: Client;

beforeEach(async () => {
  const server = createServer({ env: { NCP_DOCTOR_MOCK: '1' } });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  client = new Client({ name: 'test', version: '0.0.0' });
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
});

afterEach(async () => {
  await client.close();
});

const text = (r: unknown) => (r as TextResult).content.map((c) => c.text).join('\n');

describe('ncp-doctor MCP server', () => {
  it('lists the three tools as read-only', async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(['ncp_audit', 'ncp_cost_summary', 'ncp_explain_finding']);
    expect(tools.every((t) => t.annotations?.readOnlyHint === true)).toBe(true);
  });

  it('ncp_cost_summary returns per-service costs', async () => {
    const result = await client.callTool({ name: 'ncp_cost_summary', arguments: {} });
    const data = JSON.parse(text(result));
    expect(data.currentMonth).toBe('202611');
    expect(data.items.length).toBeGreaterThan(0);
  });

  it('ncp_audit supports category filter', async () => {
    const result = await client.callTool({ name: 'ncp_audit', arguments: { category: 'security' } });
    const data = JSON.parse(text(result));
    expect(data.results.every((r: { rule: { category: string } }) => r.rule.category === 'security')).toBe(true);
    expect(data.score.security).toBe(8);
  });

  it('ncp_audit can return markdown', async () => {
    const result = await client.callTool({ name: 'ncp_audit', arguments: { format: 'markdown' } });
    expect(text(result)).toMatch(/^# ncp-doctor 점검 리포트/);
  });

  it('ncp_explain_finding explains rule and finding ids', async () => {
    const rule = await client.callTool({ name: 'ncp_explain_finding', arguments: { id: 'acg-open-admin-port' } });
    expect(text(rule)).toContain('고치는 방법');
    const finding = await client.callTool({ name: 'ncp_explain_finding', arguments: { id: 'public-bucket/public-assets' } });
    expect(text(finding)).toContain('public-assets');
    const unknown = (await client.callTool({ name: 'ncp_explain_finding', arguments: { id: 'nope' } })) as TextResult;
    expect(unknown.isError).toBe(true);
  });

  it('returns a tool error without leaking anything when credentials are missing', async () => {
    const server = createServer({ env: {} });
    const [ct, st] = InMemoryTransport.createLinkedPair();
    const c = new Client({ name: 'test', version: '0.0.0' });
    await Promise.all([server.connect(st), c.connect(ct)]);
    const result = (await c.callTool({ name: 'ncp_audit', arguments: {} })) as TextResult;
    expect(result.isError).toBe(true);
    expect(text(result)).toContain('NCP_ACCESS_KEY');
    await c.close();
  });
});
