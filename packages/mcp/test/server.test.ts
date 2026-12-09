import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createServer } from '../src/server.js';

type TextResult = {
  content: Array<{ type: string; text: string }>;
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
};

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
const structured = (r: unknown) => (r as TextResult).structuredContent;

describe('ncp-doctor MCP server', () => {
  it('lists the three tools as read-only with output schemas', async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(['ncp_audit', 'ncp_cost_summary', 'ncp_explain_finding']);
    expect(tools.every((t) => t.annotations?.readOnlyHint === true)).toBe(true);
    expect(tools.every((t) => t.outputSchema)).toBeTruthy();
  });

  it('exposes setup/rules resources and prompts', async () => {
    const { resources } = await client.listResources();
    expect(resources.map((r) => r.uri).sort()).toEqual(
      expect.arrayContaining(['ncp-doctor://setup', 'ncp-doctor://rules', 'ncp-doctor://report/latest']),
    );
    const setup = await client.readResource({ uri: 'ncp-doctor://setup' });
    expect(setup.contents[0]).toMatchObject({ mimeType: 'text/markdown' });
    expect((setup.contents[0] as { text: string }).text).toContain('ncp-doctor init');

    const { prompts } = await client.listPrompts();
    expect(prompts.map((p) => p.name).sort()).toEqual(['audit-ncp-account', 'explain-ncp-finding', 'fix-critical-findings']);
  });

  it('ncp_cost_summary returns structured per-service costs', async () => {
    const result = await client.callTool({ name: 'ncp_cost_summary', arguments: {} });
    const data = structured(result) as { currentMonth: string; items: unknown[] };
    expect(data.currentMonth).toBe('202611');
    expect(data.items.length).toBeGreaterThan(0);
    expect(text(result)).toContain('202611');
  });

  it('ncp_audit supports category filter via structuredContent', async () => {
    const result = await client.callTool({ name: 'ncp_audit', arguments: { category: 'security' } });
    const data = structured(result) as { items: Array<{ category: string }>; score: { security: number } };
    expect(data.items.every((i) => i.category === 'security')).toBe(true);
    expect(data.score.security).toBe(8);
    expect(text(result)).toMatch(/^# ncp-doctor 점검 리포트/);
  });

  it('ncp_audit can return json text', async () => {
    const result = await client.callTool({ name: 'ncp_audit', arguments: { format: 'json' } });
    expect(JSON.parse(text(result)).score.overall).toBe(37);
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

  it('marks ncp_audit as an error when every rule fails to evaluate', async () => {
    const failingFetch = (async () => {
      throw new Error('network down');
    }) as typeof fetch;
    const server = createServer({
      env: { NCP_ACCESS_KEY: 'TESTACCESSKEY000001', NCP_SECRET_KEY: 'TESTSECRETKEY000001' },
      fetch: failingFetch,
      retryDelayMs: 0,
    });
    const [ct, st] = InMemoryTransport.createLinkedPair();
    const c = new Client({ name: 'test', version: '0.0.0' });
    await Promise.all([server.connect(st), c.connect(ct)]);
    const result = (await c.callTool({
      name: 'ncp_audit',
      arguments: { rules: ['cost-spike'] },
    })) as TextResult;
    expect(result.isError).toBe(true);
    expect(text(result)).toMatch(/점검을 완료하지 못했/);
    expect(structured(result)).toMatchObject({ score: { overall: null } });
    await c.close();
  });

  it('does not reuse a mock lastReport when explaining a live finding', async () => {
    await client.callTool({ name: 'ncp_audit', arguments: { mock: true } });
    const result = (await client.callTool({
      name: 'ncp_explain_finding',
      arguments: { id: 'public-bucket/public-assets', mock: false },
    })) as TextResult;
    expect(result.isError).toBe(true);
    expect(text(result)).not.toContain('public-assets');
  });
});
