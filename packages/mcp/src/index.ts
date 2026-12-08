#!/usr/bin/env node
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { safeErrorMessage } from '@ncp-doctor/core';
import { createServer } from './server.js';

// stdout carries the MCP protocol; diagnostics go to stderr only.
createServer()
  .connect(new StdioServerTransport())
  .catch((error: unknown) => {
    process.stderr.write(`ncp-doctor-mcp: ${safeErrorMessage(error)}\n`);
    process.exit(1);
  });
