import type { Identity } from '#domain/identity/identity';

type IdentityCredentials = Identity & {
  normalizedEmail: string;
  passwordHash: string;
};

const publicIdentity = (identity: IdentityCredentials): Identity => ({
  subject: identity.subject,
  connection: identity.connection,
  email: identity.email,
});

export { publicIdentity, type IdentityCredentials };
