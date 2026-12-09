import type { ServerInstance } from '../collector.js';
import type { FindingInput } from '../types.js';

export function isRunning(server: ServerInstance): boolean {
  return server.serverInstanceStatus?.code === 'RUN';
}

export function isBlank(value: string | undefined | null): boolean {
  return value === undefined || value === null || value.trim() === '';
}

export const GIB = 1024 ** 3;

/** Run `fn` for every item. Keep findings from successes; only throw if nothing was found. */
export async function keepGoing<T>(
  items: readonly T[],
  fn: (item: T) => Promise<FindingInput[]>,
): Promise<FindingInput[]> {
  const out: FindingInput[] = [];
  let firstError: unknown;
  for (const item of items) {
    try {
      out.push(...(await fn(item)));
    } catch (error) {
      firstError ??= error;
    }
  }
  if (out.length === 0 && firstError !== undefined) throw firstError;
  return out;
}
