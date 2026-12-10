import { AccessTokenJoseProviderAdapter } from '#infrastructure/cryptography/access-token-jose.provider.adapter';
import { connectMongooseDatabase } from '#infrastructure/persistence/database-mongoose.connection.adapter';
import { buildSigningKeyModel } from '#infrastructure/persistence/signing-key.model';
import { exportPKCS8, generateKeyPair } from 'jose';
import { mongo } from 'mongoose';

const keyId = 'active';

const initializeSigningKey = async (
  uri: string,
  issuer: string,
  audience: string,
) => {
  const connection = await connectMongooseDatabase(uri);
  try {
    const model = buildSigningKeyModel(connection);
    let record = await model.findById(keyId).lean().exec();
    if (!record) {
      const { privateKey } = await generateKeyPair('RS256', {
        extractable: true,
        modulusLength: 2048,
      });
      const candidate = await exportPKCS8(privateKey);
      try {
        record = await model
          .findOneAndUpdate(
            { _id: keyId },
            { $setOnInsert: { privateKey: candidate } },
            { upsert: true, returnDocument: 'after', runValidators: true },
          )
          .lean()
          .exec();
      } catch (error) {
        if (
          !(error instanceof mongo.MongoServerError) ||
          error.code !== 11000 ||
          error.keyPattern?._id !== 1
        )
          throw error;
        record = await model.findById(keyId).lean().exec();
      }
    }
    if (!record || typeof record.privateKey !== 'string')
      throw new Error('Invalid stored signing key');
    return await AccessTokenJoseProviderAdapter.create(
      record.privateKey,
      issuer,
      audience,
    );
  } finally {
    await connection.close();
  }
};

export { initializeSigningKey };
