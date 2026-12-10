import type { Identity } from '#domain/identity/identity';
import {
  publicIdentity,
  type IdentityCredentials,
} from '#domain/identity/identity-credentials';
import { identityKey } from '#domain/identity/identity-key';
import type { IdentityRepositoryPort } from '#domain/identity/identity.repository.port';
import type { PasswordCryptographyPort } from '#domain/identity/password-cryptography.port';
import { randomUUID } from 'node:crypto';

type CreateIdentityInput = {
  connection: string;
  email: string;
  password: string;
};

class CreateIdentityUseCase {
  private readonly repository: IdentityRepositoryPort;
  private readonly passwords: PasswordCryptographyPort;

  constructor(
    repository: IdentityRepositoryPort,
    passwords: PasswordCryptographyPort,
  ) {
    this.repository = repository;
    this.passwords = passwords;
  }

  async execute(input: CreateIdentityInput): Promise<Identity> {
    const key = identityKey(input.connection, input.email);
    const identity: IdentityCredentials = {
      ...key,
      subject: `auth0|${randomUUID()}`,
      email: input.email,
      passwordHash: await this.passwords.hashPassword(input.password),
    };
    await this.repository.insert(identity);
    return publicIdentity(identity);
  }
}

export { CreateIdentityUseCase, type CreateIdentityInput };
