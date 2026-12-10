import type { Identity } from '#domain/identity/identity';
import type { JsonObject } from '#domain/identity/user-metadata';

type IdentityCredentials = Identity & {
  normalizedEmail: string;
  passwordHash: string;
  userMetadata: JsonObject;
};

const publicIdentity = (identity: IdentityCredentials): Identity => ({
  subject: identity.subject,
  connection: identity.connection,
  email: identity.email,
});

export { publicIdentity, type IdentityCredentials };
