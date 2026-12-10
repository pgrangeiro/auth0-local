import type { PasswordCryptographyProviderPort } from '#domain/cryptography/password-cryptography.provider.port';
import { AuthenticateIdentityUseCase } from '#domain/identity/authenticate-identity.use-case';
import { CreateIdentityUseCase } from '#domain/identity/create-identity.use-case';
import type { IdentityRepositoryPort } from '#domain/identity/identity.repository.port';
import { PasswordScryptProviderAdapter } from '#infrastructure/cryptography/password-scrypt.provider.adapter';

const initializeIdentities = (
  repository: IdentityRepositoryPort,
  passwords: PasswordCryptographyProviderPort = new PasswordScryptProviderAdapter(),
) => ({
  createIdentity: new CreateIdentityUseCase(repository, passwords),
  authenticateIdentity: new AuthenticateIdentityUseCase(repository, passwords),
});

export { initializeIdentities };
