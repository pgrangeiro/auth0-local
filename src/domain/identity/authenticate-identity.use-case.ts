import type { PasswordCryptographyProviderPort } from '#domain/cryptography/password-cryptography.provider.port';
import type { Identity } from '#domain/identity/identity';
import { publicIdentity } from '#domain/identity/identity-credentials';
import { identityKey } from '#domain/identity/identity-key';
import type { IdentityRepositoryPort } from '#domain/identity/identity.repository.port';

type AuthenticateIdentityInput = {
  connection: string;
  email: string;
  password: string;
};

class AuthenticateIdentityUseCase {
  private readonly repository: IdentityRepositoryPort;
  private readonly passwords: PasswordCryptographyProviderPort;

  constructor(
    repository: IdentityRepositoryPort,
    passwords: PasswordCryptographyProviderPort,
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
