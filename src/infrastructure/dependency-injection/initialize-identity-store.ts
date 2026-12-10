import type { IdentityRepositoryPort } from '#domain/identity/identity.repository.port';
import { connectMongooseDatabase } from '#infrastructure/persistence/database-mongoose.connection.adapter';
import { IdentityMongooseRepositoryAdapter } from '#infrastructure/persistence/identity/identity-mongoose.repository.adapter';
import { buildIdentityModel } from '#infrastructure/persistence/identity/identity.model';

type IdentityStore = {
  repository: IdentityRepositoryPort;
  close(): Promise<void>;
};

const initializeIdentityStore = async (uri: string): Promise<IdentityStore> => {
  const connection = await connectMongooseDatabase(uri);
  try {
    const repository = new IdentityMongooseRepositoryAdapter(
      buildIdentityModel(connection),
    );
    await repository.initialize();
    return { repository, close: () => connection.close() };
  } catch (error) {
    await connection.close();
    throw error;
  }
};

export { initializeIdentityStore, type IdentityStore };
