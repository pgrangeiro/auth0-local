import {
  authenticateIdentity,
  createIdentity,
  identityKey,
  type IdentityRepository,
  type StoredIdentity,
} from '#src/identities/identity';
import { hashPassword, verifyPassword } from '#src/identities/password';
import { describe, expect, it } from 'vitest';

describe('identity credentials', () => {
  it('normalizes email only and rejects empty identity keys', () => {
    expect(identityKey('Database', ' Local@Example.test ')).toEqual({
      connection: 'Database',
      normalizedEmail: 'local@example.test',
    });
    expect(() => identityKey(' ', 'local@example.test')).toThrow('Connection');
    expect(() => identityKey('Database', ' ')).toThrow('Email');
  });

  it('uses salted hashes and preserves password whitespace', async () => {
    const password = ' synthetic-test-password ';
    const first = await hashPassword(password);
    const second = await hashPassword(password);
    expect(first).not.toBe(second);
    expect(first).not.toContain(password);
    expect(await verifyPassword(password, first)).toBe(true);
    expect(await verifyPassword(password.trim(), first)).toBe(false);
    expect(await verifyPassword('', first)).toBe(false);
    await expect(hashPassword('')).rejects.toThrow('empty');
    await expect(verifyPassword(password, 'plaintext')).rejects.toThrow('hash');
    await expect(verifyPassword('', 'scrypt-v2$invalid')).rejects.toThrow(
      'hash',
    );
  });

  it('returns a stable public identity without exposing its hash', async () => {
    let saved: StoredIdentity | undefined;
    const repository: IdentityRepository = {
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
      password: 'synthetic-test-password',
    };
    const identity = await createIdentity(repository, input);
    expect(identity.subject).toMatch(
      /^auth0\|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/,
    );
    expect(identity.email).toBe(input.email);
    expect(identity).not.toHaveProperty('passwordHash');
    expect(
      await authenticateIdentity(repository, {
        ...input,
        email: 'local@example.test',
      }),
    ).toEqual(identity);
    expect(
      await authenticateIdentity(repository, {
        ...input,
        connection: 'database',
      }),
    ).toBeNull();
    expect(
      await authenticateIdentity(repository, { ...input, password: 'wrong' }),
    ).toBeNull();
  });
});
