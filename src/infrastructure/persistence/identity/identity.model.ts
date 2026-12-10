import type { IdentityCredentials } from '#domain/identity/identity-credentials';
import { scryptHashPattern } from '#infrastructure/cryptography/password-scrypt.provider.adapter';
import { Schema, type Connection } from 'mongoose';

const subjectPattern =
  /^auth0\|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;

const identitySchema = new Schema<IdentityCredentials>(
  {
    subject: { type: String, required: true, match: subjectPattern },
    connection: { type: String, required: true },
    email: { type: String, required: true },
    normalizedEmail: { type: String, required: true },
    passwordHash: { type: String, required: true, match: scryptHashPattern },
  },
  {
    collection: 'identities',
    versionKey: false,
    strict: 'throw',
    bufferCommands: false,
    autoCreate: false,
    autoIndex: false,
  },
);
identitySchema.index(
  { connection: 1, normalizedEmail: 1 },
  { unique: true, name: 'connection_email_unique' },
);

const buildIdentityModel = (connection: Connection) =>
  connection.model<IdentityCredentials>('Identity', identitySchema);

export { buildIdentityModel, subjectPattern };
