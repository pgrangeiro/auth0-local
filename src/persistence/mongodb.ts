import {
  DuplicateIdentityError,
  identityKey,
  type IdentityRepository,
  type StoredIdentity,
} from '#src/identities/identity';
import { createConnection, mongo, Schema } from 'mongoose';

const databaseName = 'auth0_local';
const collectionName = 'identities';
const uniquenessIndex = 'connection_email_unique';

const subjectPattern =
  /^auth0\|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const passwordHashPattern = /^scrypt-v1\$[a-f0-9]{32}\$[a-f0-9]{128}$/;

const identitySchema = new Schema<StoredIdentity>(
  {
    subject: { type: String, required: true, match: subjectPattern },
    connection: { type: String, required: true },
    email: { type: String, required: true },
    normalizedEmail: { type: String, required: true },
    passwordHash: { type: String, required: true, match: passwordHashPattern },
  },
  {
    collection: collectionName,
    versionKey: false,
    strict: 'throw',
    bufferCommands: false,
    autoCreate: false,
    autoIndex: false,
  },
);
identitySchema.index(
  { connection: 1, normalizedEmail: 1 },
  { unique: true, name: uniquenessIndex },
);

const validateIdentity = (record: Record<string, unknown>): StoredIdentity => {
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
    !passwordHashPattern.test(passwordHash)
  ) {
    throw new Error('Invalid stored identity');
  }
  return { subject, connection, email, normalizedEmail, passwordHash };
};

const getDatabaseUri = (environment: NodeJS.ProcessEnv): string => {
  const uri = environment.MONGODB_URI?.trim();
  if (!uri || !/^mongodb(?:\+srv)?:\/\/\S+$/.test(uri)) {
    throw new Error('MONGODB_URI must be a MongoDB connection URI');
  }
  return uri;
};

const connectIdentityStore = async (uri: string) => {
  const connection = createConnection(uri, {
    dbName: databaseName,
    bufferCommands: false,
    serverSelectionTimeoutMS: 5000,
    connectTimeoutMS: 5000,
    socketTimeoutMS: 10000,
  });
  try {
    await connection.asPromise();
    const identities = connection.model<StoredIdentity>('Identity', identitySchema);
    await identities.createIndexes();
    const repository: IdentityRepository = {
      async insert(identity) {
        const record = validateIdentity(identity);
        try {
          await identities.create(record);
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
      },
      async find(connection, normalizedEmail) {
        const record = await identities.findOne({
          connection,
          normalizedEmail,
        }).lean().exec();
        return record ? validateIdentity(record) : null;
      },
      async reset() {
        const result = await identities.deleteMany({}).exec();
        if (!result.acknowledged)
          throw new Error('Identity reset was not acknowledged');
        return result.deletedCount;
      },
    };
    return { repository, close: () => connection.close() };
  } catch (error) {
    await connection.close();
    throw error;
  }
};

export { connectIdentityStore, getDatabaseUri };
