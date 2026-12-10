import { AuthenticateIdentityUseCase } from '#domain/identity/authenticate-identity.use-case';
import { CreateIdentityUseCase } from '#domain/identity/create-identity.use-case';
import type { IdentityCredentials } from '#domain/identity/identity-credentials';
import { identityKey } from '#domain/identity/identity-key';
import type { IdentityRepositoryPort } from '#domain/identity/identity.repository.port';
import { describe, expect, it, vi } from 'vitest';

describe('identity use cases', () => {
  it('normalizes email only and rejects empty identity keys', () => {
    expect(identityKey('Database', ' Local@Example.test ')).toEqual({
      connection: 'Database',
      normalizedEmail: 'local@example.test',
    });
    expect(() => identityKey(' ', 'local@example.test')).toThrow('Connection');
    expect(() => identityKey('Database', ' ')).toThrow('Email');
  });

  it('uses injected ports and returns a stable public identity without its hash', async () => {
    let saved: IdentityCredentials | undefined;
    const repository: IdentityRepositoryPort = {
      async insert(identity) {
        saved = identity;
      },
      async find(connection, email) {
        return saved?.connection === connection &&
          saved.normalizedEmail === email
          ? saved
          : null;
      },
      async reset() {
        saved = undefined;
        return 1;
      },
    };
    const input = {
      connection: 'Database',
      email: ' Local@Example.test ',
      password: ' synthetic-test-password ',
    };
    const passwords = {
      hashPassword: vi.fn(async () => 'synthetic-hash'),
      verifyPassword: vi.fn(
        async (password: string, hash: string) =>
          password === input.password && hash === 'synthetic-hash',
      ),
    };
    const create = new CreateIdentityUseCase(repository, passwords);
    const authenticate = new AuthenticateIdentityUseCase(repository, passwords);
    const identity = await create.execute(input);
    expect(passwords.hashPassword).toHaveBeenCalledWith(input.password);
    expect(identity.subject).toMatch(
      /^auth0\|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/,
    );
    expect(identity.email).toBe(input.email);
    expect(identity).not.toHaveProperty('passwordHash');
    expect(
      await authenticate.execute({ ...input, email: 'local@example.test' }),
    ).toEqual(identity);
    expect(
      await authenticate.execute({ ...input, connection: 'database' }),
    ).toBeNull();
    expect(
      await authenticate.execute({ ...input, password: 'wrong' }),
    ).toBeNull();
    expect(passwords.verifyPassword).toHaveBeenCalledTimes(2);
  });
});
