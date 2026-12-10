import type { Identity } from '#domain/identity/identity';
import { publicIdentity } from '#domain/identity/identity-credentials';
import { identityKey } from '#domain/identity/identity-key';
import type { IdentityRepositoryPort } from '#domain/identity/identity.repository.port';
import type { PasswordCryptographyPort } from '#domain/identity/password-cryptography.port';

type AuthenticateIdentityInput = {
  connection: string;
  email: string;
  password: string;
};

class AuthenticateIdentityUseCase {
  private readonly repository: IdentityRepositoryPort;
  private readonly passwords: PasswordCryptographyPort;

  constructor(
    repository: IdentityRepositoryPort,
    passwords: PasswordCryptographyPort,
  ) {
    this.repository = repository;
    this.passwords = passwords;
  }

  async execute(input: AuthenticateIdentityInput): Promise<Identity | null> {
    const key = identityKey(input.connection, input.email);
    const identity = await this.repository.find(
      key.connection,
      key.normalizedEmail,
    );
    if (!identity) return null;
    return (await this.passwords.verifyPassword(
      input.password,
      identity.passwordHash,
    ))
      ? publicIdentity(identity)
      : null;
  }
}

export { AuthenticateIdentityUseCase, type AuthenticateIdentityInput };
