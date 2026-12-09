import { describe, expect, it } from 'vitest';
import { isRunning, keepGoing } from '../../src/rules/helpers.js';

describe('keepGoing', () => {
  it('keeps findings after a later item fails', async () => {
    const out = await keepGoing(['ok', 'fail'], async (id) => {
      if (id === 'fail') throw new Error('nope');
      return [{ resourceId: id, message: 'hit' }];
    });
    expect(out).toEqual([{ resourceId: 'ok', message: 'hit' }]);
  });

  it('throws the first error when nothing is found', async () => {
    await expect(
      keepGoing(['a'], async () => {
        throw new Error('empty-fail');
      }),
    ).rejects.toThrow('empty-fail');
  });
});

describe('isRunning', () => {
  it('treats RUN as running', () => {
    expect(isRunning({ serverInstanceNo: '1', serverInstanceStatus: { code: 'RUN' } })).toBe(true);
    expect(isRunning({ serverInstanceNo: '1', serverInstanceStatus: { code: 'NSTOP' } })).toBe(false);
    expect(isRunning({ serverInstanceNo: '1' })).toBe(false);
  });
});
