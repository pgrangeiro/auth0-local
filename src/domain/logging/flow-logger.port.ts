type FlowName = 'signup' | 'issue-access-token';
type FlowEvent =
  | { flow: FlowName; state: 'started' }
  | {
      flow: FlowName;
      state: 'completed' | 'rejected' | 'failed';
      durationMs: number;
    };

type FlowLoggerPort = {
  write(event: FlowEvent): void;
  reportFailure(): void;
};

export type { FlowEvent, FlowLoggerPort, FlowName };
