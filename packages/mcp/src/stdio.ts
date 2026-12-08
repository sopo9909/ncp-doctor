import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { loadEnvFiles, safeErrorMessage, type Env } from '@ncp-doctor/core';
import { createServer } from './server.js';

/** Starts the MCP server on stdio. Does not return until the client disconnects. */
export async function startStdio(env: Env = process.env): Promise<void> {
  loadEnvFiles(env);
  const server = createServer({ env });
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

export async function startStdioOrExit(env: Env = process.env): Promise<void> {
  try {
    await startStdio(env);
  } catch (error) {
    process.stderr.write(`ncp-doctor-mcp: ${safeErrorMessage(error)}\n`);
    process.exit(1);
  }
}
