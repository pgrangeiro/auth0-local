import { AuthenticateIdentityUseCase } from '#domain/identity/authenticate-identity.use-case';
import { CreateIdentityUseCase } from '#domain/identity/create-identity.use-case';
import type { IdentityRepositoryPort } from '#domain/identity/identity.repository.port';
import type { PasswordCryptographyPort } from '#domain/identity/password-cryptography.port';
import { PasswordScryptAdapter } from '#infrastructure/cryptography/password-scrypt.adapter';

const initializeIdentities = (
  repository: IdentityRepositoryPort,
  passwords: PasswordCryptographyPort = new PasswordScryptAdapter(),
) => ({
  createIdentity: new CreateIdentityUseCase(repository, passwords),
  authenticateIdentity: new AuthenticateIdentityUseCase(repository, passwords),
});

export { initializeIdentities };
