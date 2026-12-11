import type {
  FlowEvent,
  FlowLoggerPort,
} from '#domain/logging/flow-logger.port';

class ConsoleFlowLoggerAdapter implements FlowLoggerPort {
  write(event: FlowEvent): void {
    console.log(JSON.stringify(event));
  }

  reportFailure(): void {
    console.error('Flow logging failed');
  }
}

export { ConsoleFlowLoggerAdapter };
