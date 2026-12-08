import type { ServerInstance } from '../collector.js';

export function isRunning(server: ServerInstance): boolean {
  return server.serverInstanceStatus?.code === 'RUN';
}

export function isBlank(value: string | undefined | null): boolean {
  return value === undefined || value === null || value.trim() === '';
}

export const GIB = 1024 ** 3;
