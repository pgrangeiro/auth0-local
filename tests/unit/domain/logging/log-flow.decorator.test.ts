import { decorateFlow } from '#domain/logging/log-flow.decorator';
import type { FlowLoggerPort } from '#domain/logging/flow-logger.port';
import { describe, expect, it, vi } from 'vitest';

const createLogger = () => ({
  write: vi.fn<FlowLoggerPort['write']>(),
  reportFailure: vi.fn<FlowLoggerPort['reportFailure']>(),
});

describe('flow logging', () => {
  it('preserves binding and results while logging only fixed fields for concurrent calls', async () => {
    const logger = createLogger();
    const owner = {
      prefix: 'sensitive-result',
      async execute(input: string) {
        return `${this.prefix}:${input}`;
      },
    };
    const execute = decorateFlow(owner.execute.bind(owner), 'signup', logger);
    const results = await Promise.all([
      execute('sensitive-input'),
      execute('other'),
    ]);
    expect(results).toEqual([
      'sensitive-result:sensitive-input',
      'sensitive-result:other',
    ]);
    expect(logger.write).toHaveBeenCalledTimes(4);
    const events = logger.write.mock.calls.map(([event]) => event);
    expect(events.filter((event) => event.state === 'started')).toHaveLength(2);
    const completed = events.filter((event) => event.state === 'completed');
    expect(completed).toHaveLength(2);
    for (const event of completed) {
      expect(event).toEqual({
        flow: 'signup',
        state: 'completed',
        durationMs: expect.any(Number),
      });
    }
    const serialized = JSON.stringify(events);
    expect(serialized.includes('sensitive-input')).toBe(false);
    expect(serialized.includes('sensitive-result')).toBe(false);
  });

  it('records rejection or failure and preserves returned values and errors', async () => {
    const logger = createLogger();
    const mismatch = decorateFlow(
      async () => null,
      'issue-access-token',
      logger,
      {
        rejectedResult: (result) => result === null,
      },
    );
    expect(await mismatch(undefined)).toBeNull();
    expect(logger.write).toHaveBeenLastCalledWith({
      flow: 'issue-access-token',
      state: 'rejected',
      durationMs: expect.any(Number),
    });

    const failure = new Error('sensitive-error');
    const execute = decorateFlow(
      async () => {
        throw failure;
      },
      'signup',
      logger,
    );
    await expect(execute(undefined)).rejects.toBe(failure);
    expect(logger.write).toHaveBeenLastCalledWith({
      flow: 'signup',
      state: 'failed',
      durationMs: expect.any(Number),
    });
    expect(
      JSON.stringify(logger.write.mock.calls).includes('sensitive-error'),
    ).toBe(false);
  });

  it('preserves success and original errors even if logging and fallback both fail', async () => {
    const logger = createLogger();
    logger.write.mockImplementation(() => {
      throw new Error('log failure');
    });
    logger.reportFailure.mockImplementation(() => {
      throw new Error('fallback failure');
    });
    const success = decorateFlow(async () => 'ok', 'signup', logger);
    expect(await success(undefined)).toBe('ok');
    const failure = new Error('original');
    const rejected = decorateFlow(
      async () => {
        throw failure;
      },
      'signup',
      logger,
    );
    await expect(rejected(undefined)).rejects.toBe(failure);
    expect(logger.reportFailure).toHaveBeenCalledTimes(4);
  });
});
