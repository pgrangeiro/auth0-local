import type { IssueAccessTokenUseCase } from '#domain/access-token/issue-access-token.use-case';
import { DuplicateIdentityError } from '#domain/identity/duplicate-identity.error';
import {
  RegistrationGateError,
  type SignupUseCase,
} from '#domain/identity/signup.use-case';
import type { FlowLoggerPort } from '#domain/logging/flow-logger.port';
import { decorateFlow } from '#domain/logging/log-flow.decorator';

const initializeAuthenticationFlows = (
  signup: Pick<SignupUseCase, 'execute'>,
  issue: Pick<IssueAccessTokenUseCase, 'execute'>,
  logger: FlowLoggerPort,
) => ({
  signup: {
    execute: decorateFlow(signup.execute.bind(signup), 'signup', logger, {
      rejectedError: (error) =>
        error instanceof DuplicateIdentityError ||
        (error instanceof RegistrationGateError &&
          error.outcome === 'rejected'),
    }),
  },
  issue: {
    execute: decorateFlow(
      issue.execute.bind(issue),
      'issue-access-token',
      logger,
      {
        rejectedResult: (result) => result === null,
      },
    ),
  },
});

export { initializeAuthenticationFlows };
