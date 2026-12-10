import {
  SignupUseCase,
  RegistrationGateError,
} from '#domain/identity/signup.use-case';
import { DuplicateIdentityError } from '#domain/identity/duplicate-identity.error';
import { describe, expect, it, vi } from 'vitest';

const input = {
  clientId: 'synthetic-client',
  connection: 'Database',
  email: ' User@Example.test ',
  password: 'synthetic-password',
  userMetadata: { nested: { enabled: true }, values: [1, null] },
};

describe('signup orchestration', () => {
  it('checks the gate with the complete payload before creating an identity', async () => {
    const check = vi.fn(async () => 'confirmed' as const);
    const execute = vi.fn(async () => {
      expect(check).toHaveBeenCalledOnce();
      return {
        subject: 'auth0|synthetic',
        connection: input.connection,
        email: input.email,
      };
    });
    const signup = new SignupUseCase({ check }, { execute });
    expect(await signup.execute(input)).toEqual({
      subject: 'auth0|synthetic',
      connection: input.connection,
      email: input.email,
    });
    expect(check).toHaveBeenCalledWith({
      client_id: input.clientId,
      signupEmail: input.email,
      password: input.password,
      user_metadata: input.userMetadata,
    });
    expect(execute).toHaveBeenCalledWith({
      connection: input.connection,
      email: input.email,
      password: input.password,
      userMetadata: input.userMetadata,
    });
  });

  it.each(['rejected', 'unavailable', 'timeout'] as const)(
    'does not create after %s',
    async (outcome) => {
      const execute = vi.fn();
      const signup = new SignupUseCase(
        { check: async () => outcome },
        { execute },
      );
      await expect(signup.execute(input)).rejects.toMatchObject({ outcome });
      await expect(signup.execute(input)).rejects.toBeInstanceOf(
        RegistrationGateError,
      );
      expect(execute).not.toHaveBeenCalled();
    },
  );

  it('surfaces creation failures after gate confirmation without retry', async () => {
    const check = vi.fn(async () => 'confirmed' as const);
    const execute = vi.fn(async () => {
      throw new DuplicateIdentityError();
    });
    await expect(
      new SignupUseCase({ check }, { execute }).execute(input),
    ).rejects.toBeInstanceOf(DuplicateIdentityError);
    expect(check).toHaveBeenCalledOnce();
  });
});
