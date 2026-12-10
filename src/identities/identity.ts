import { hashPassword, verifyPassword } from '#src/identities/password';
import { randomUUID } from 'node:crypto';

type Identity = {
  subject: string;
  connection: string;
  email: string;
};

type StoredIdentity = Identity & {
  normalizedEmail: string;
  passwordHash: string;
};

interface IdentityRepository {
  insert(identity: StoredIdentity): Promise<void>;
  find(
    connection: string,
    normalizedEmail: string,
  ): Promise<StoredIdentity | null>;
  reset(): Promise<number>;
}

class DuplicateIdentityError extends Error {
  constructor() {
    super('Identity already exists');
    this.name = 'DuplicateIdentityError';
  }
}

const identityKey = (connection: string, email: string) => {
  if (!connection.trim()) throw new Error('Connection must not be empty');
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail) throw new Error('Email must not be empty');
  return { connection, normalizedEmail };
};

const publicIdentity = (identity: StoredIdentity): Identity => ({
  subject: identity.subject,
  connection: identity.connection,
  email: identity.email,
});

const createIdentity = async (
  repository: IdentityRepository,
  input: { connection: string; email: string; password: string },
): Promise<Identity> => {
  const key = identityKey(input.connection, input.email);
  const identity: StoredIdentity = {
    ...key,
    subject: `auth0|${randomUUID()}`,
    email: input.email,
    passwordHash: await hashPassword(input.password),
  };
  await repository.insert(identity);
  return publicIdentity(identity);
};

const authenticateIdentity = async (
  repository: IdentityRepository,
  input: { connection: string; email: string; password: string },
): Promise<Identity | null> => {
  const key = identityKey(input.connection, input.email);
  const identity = await repository.find(key.connection, key.normalizedEmail);
  if (!identity) return null;
  return (await verifyPassword(input.password, identity.passwordHash))
    ? publicIdentity(identity)
    : null;
};

export {
  authenticateIdentity,
  createIdentity,
  DuplicateIdentityError,
  identityKey,
  type Identity,
  type IdentityRepository,
  type StoredIdentity,
};
