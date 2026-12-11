import { DuplicateIdentityError } from '#domain/identity/duplicate-identity.error';
import { RegistrationGateError } from '#domain/identity/signup.use-case';
import { initializeAuthenticationFlows } from '#infrastructure/dependency-injection/initialize-authentication-flows';
import { describe, expect, it, vi } from 'vitest';

describe('authentication flow composition', () => {
  it('classifies expected rejections separately from operational errors', async () => {
    const write = vi.fn();
    const signup = { execute: vi.fn() };
    const issue = { execute: vi.fn() };
    const flows = initializeAuthenticationFlows(signup, issue, {
      write,
      reportFailure: vi.fn(),
    });
    const input = {
      clientId: 'client',
      connection: 'Database',
      email: 'user@example.test',
      password: 'synthetic',
      userMetadata: {},
    };
    for (const error of [
      new RegistrationGateError('rejected'),
      new DuplicateIdentityError(),
    ]) {
      signup.execute.mockRejectedValueOnce(error);
      await expect(flows.signup.execute(input)).rejects.toBe(error);
      expect(write).toHaveBeenLastCalledWith(
        expect.objectContaining({ flow: 'signup', state: 'rejected' }),
      );
    }
    const unavailable = new RegistrationGateError('unavailable');
    signup.execute.mockRejectedValueOnce(unavailable);
    await expect(flows.signup.execute(input)).rejects.toBe(unavailable);
    expect(write).toHaveBeenLastCalledWith(
      expect.objectContaining({ flow: 'signup', state: 'failed' }),
    );
    issue.execute.mockResolvedValueOnce(null);
    await expect(
      flows.issue.execute({ username: input.email, password: input.password }),
    ).resolves.toBeNull();
    expect(write).toHaveBeenLastCalledWith(
      expect.objectContaining({
        flow: 'issue-access-token',
        state: 'rejected',
      }),
    );
  });
});
