import type {
  FlowEvent,
  FlowLoggerPort,
  FlowName,
} from '#domain/logging/flow-logger.port';

type FlowOutcome<Result> = {
  rejectedResult?: (result: Result) => boolean;
  rejectedError?: (error: unknown) => boolean;
};

const decorateFlow = <Input, Result>(
  execute: (input: Input) => Promise<Result>,
  flow: FlowName,
  logger: FlowLoggerPort,
  outcome: FlowOutcome<Result> = {},
): ((input: Input) => Promise<Result>) => {
  const write = (event: FlowEvent) => {
    try {
      logger.write(event);
    } catch {
      try {
        logger.reportFailure();
      } catch {
        // A failed fallback must not change an authentication result.
      }
    }
  };

  return async (input: Input): Promise<Result> => {
    const started = performance.now();
    write({ flow, state: 'started' });
    let result: Result;
    try {
      result = await execute(input);
    } catch (error) {
      write({
        flow,
        state: outcome.rejectedError?.(error) ? 'rejected' : 'failed',
        durationMs: performance.now() - started,
      });
      throw error;
    }
    write({
      flow,
      state: outcome.rejectedResult?.(result) ? 'rejected' : 'completed',
      durationMs: performance.now() - started,
    });
    return result;
  };
};

export { decorateFlow };
