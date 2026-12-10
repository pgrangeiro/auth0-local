import type { PasswordCryptographyProviderPort } from '#domain/cryptography/password-cryptography.provider.port';
import type { Identity } from '#domain/identity/identity';
import {
  publicIdentity,
  type IdentityCredentials,
} from '#domain/identity/identity-credentials';
import { identityKey } from '#domain/identity/identity-key';
import type { IdentityRepositoryPort } from '#domain/identity/identity.repository.port';
import type { JsonObject } from '#domain/identity/user-metadata';
import { randomUUID } from 'node:crypto';

type CreateIdentityInput = {
  connection: string;
  email: string;
  password: string;
  userMetadata?: JsonObject;
};

class CreateIdentityUseCase {
  private readonly repository: IdentityRepositoryPort;
  private readonly passwords: PasswordCryptographyProviderPort;

  constructor(
    repository: IdentityRepositoryPort,
    passwords: PasswordCryptographyProviderPort,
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
      userMetadata: input.userMetadata ?? {},
    };
    await this.repository.insert(identity);
    return publicIdentity(identity);
  }
}

export { CreateIdentityUseCase, type CreateIdentityInput };
