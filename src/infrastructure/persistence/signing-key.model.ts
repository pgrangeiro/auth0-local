import { Schema, type Connection } from 'mongoose';

type SigningKeyRecord = {
  _id: string;
  privateKey: string;
};

const signingKeySchema = new Schema<SigningKeyRecord>(
  {
    _id: { type: String, required: true },
    privateKey: { type: String, required: true },
  },
  {
    collection: 'signing_keys',
    versionKey: false,
    strict: 'throw',
    bufferCommands: false,
    autoCreate: false,
    autoIndex: false,
  },
);

const buildSigningKeyModel = (connection: Connection) =>
  connection.model<SigningKeyRecord>('SigningKey', signingKeySchema);

export { buildSigningKeyModel };
