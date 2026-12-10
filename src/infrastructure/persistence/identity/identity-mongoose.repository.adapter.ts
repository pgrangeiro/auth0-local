import { DuplicateIdentityError } from '#domain/identity/duplicate-identity.error';
import type { IdentityCredentials } from '#domain/identity/identity-credentials';
import { identityKey } from '#domain/identity/identity-key';
import type { IdentityRepositoryPort } from '#domain/identity/identity.repository.port';
import { isJsonObject } from '#domain/identity/user-metadata';
import { scryptHashPattern } from '#infrastructure/cryptography/password-scrypt.provider.adapter';
import {
  subjectPattern,
  type IdentityRecord,
} from '#infrastructure/persistence/identity/identity.model';
import { mongo, type Model } from 'mongoose';

const validateIdentity = (
  record: Record<string, unknown>,
): IdentityCredentials => {
  const { subject, connection, email, normalizedEmail, passwordHash } = record;
  if (
    typeof subject !== 'string' ||
    !subjectPattern.test(subject) ||
    typeof connection !== 'string' ||
    !connection.trim() ||
    typeof email !== 'string' ||
    !email.trim() ||
    typeof normalizedEmail !== 'string' ||
    normalizedEmail !== identityKey(connection, email).normalizedEmail ||
    typeof passwordHash !== 'string' ||
    !scryptHashPattern.test(passwordHash)
  ) {
    throw new Error('Invalid stored identity');
  }
  let userMetadata: unknown = {};
  if (record.userMetadataJson !== undefined) {
    if (typeof record.userMetadataJson !== 'string')
      throw new Error('Invalid stored identity metadata');
    try {
      userMetadata = JSON.parse(record.userMetadataJson) as unknown;
    } catch {
      throw new Error('Invalid stored identity metadata');
    }
  }
  if (!isJsonObject(userMetadata))
    throw new Error('Invalid stored identity metadata');
  return {
    subject,
    connection,
    email,
    normalizedEmail,
    passwordHash,
    userMetadata,
  };
};

class IdentityMongooseRepositoryAdapter implements IdentityRepositoryPort {
  private readonly model: Model<IdentityRecord>;

  constructor(model: Model<IdentityRecord>) {
    this.model = model;
  }

  async initialize(): Promise<void> {
    await this.model.createIndexes();
  }

  async insert(identity: IdentityCredentials): Promise<void> {
    if (!isJsonObject(identity.userMetadata))
      throw new Error('Invalid identity metadata');
    const { userMetadata, ...fields } = identity;
    const record: IdentityRecord = {
      ...fields,
      userMetadataJson: JSON.stringify(userMetadata),
    };
    validateIdentity(record);
    try {
      await this.model.create(record);
    } catch (error) {
      if (
        error instanceof mongo.MongoServerError &&
        error.code === 11000 &&
        error.keyPattern?.connection === 1 &&
        error.keyPattern?.normalizedEmail === 1
      ) {
        throw new DuplicateIdentityError();
      }
      throw error;
    }
  }

  async find(
    connection: string,
    normalizedEmail: string,
  ): Promise<IdentityCredentials | null> {
    const record = await this.model
      .findOne({ connection, normalizedEmail })
      .lean()
      .exec();
    return record ? validateIdentity(record) : null;
  }

  async reset(): Promise<number> {
    const result = await this.model.deleteMany({}).exec();
    if (!result.acknowledged)
      throw new Error('Identity reset was not acknowledged');
    return result.deletedCount;
  }
}

export { IdentityMongooseRepositoryAdapter };
