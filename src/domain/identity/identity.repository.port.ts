import type { IdentityCredentials } from '#domain/identity/identity-credentials';

interface IdentityRepositoryPort {
  insert(identity: IdentityCredentials): Promise<void>;
  find(
    connection: string,
    normalizedEmail: string,
  ): Promise<IdentityCredentials | null>;
  reset(): Promise<number>;
}

export { type IdentityRepositoryPort };
