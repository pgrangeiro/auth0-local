import { decorateFlow } from '#domain/logging/log-flow.decorator';
import { ConsoleFlowLoggerAdapter } from '#infrastructure/logging/console-flow-logger.adapter';
import { describe, expect, it, vi } from 'vitest';

describe('console flow logger', () => {
  it('uses a fixed fallback diagnostic without changing the operation result', async () => {
    const output = vi.spyOn(console, 'log').mockImplementation(() => {
      throw new Error('sensitive logging failure');
    });
    const fallback = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const execute = decorateFlow(
        async () => 'synthetic-result',
        'signup',
        new ConsoleFlowLoggerAdapter(),
      );
      expect(await execute(undefined)).toBe('synthetic-result');
      expect(fallback).toHaveBeenCalledTimes(2);
      expect(fallback).toHaveBeenNthCalledWith(1, 'Flow logging failed');
      expect(fallback).toHaveBeenNthCalledWith(2, 'Flow logging failed');
    } finally {
      output.mockRestore();
      fallback.mockRestore();
    }
  });
});
