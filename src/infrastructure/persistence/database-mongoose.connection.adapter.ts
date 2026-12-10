import { createConnection } from 'mongoose';

const connectMongooseDatabase = async (uri: string) => {
  const connection = createConnection(uri, {
    dbName: 'auth0_local',
    bufferCommands: false,
    serverSelectionTimeoutMS: 5000,
    connectTimeoutMS: 5000,
    socketTimeoutMS: 10000,
  });
  try {
    await connection.asPromise();
    return connection;
  } catch (error) {
    await connection.close();
    throw error;
  }
};

export { connectMongooseDatabase };
