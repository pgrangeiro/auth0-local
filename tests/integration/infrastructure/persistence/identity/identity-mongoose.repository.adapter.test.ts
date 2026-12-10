import { resetIdentities } from '#infrastructure/cli/reset-identities';
import { DuplicateIdentityError } from '#domain/identity/duplicate-identity.error';
import type { CreateIdentityInput } from '#domain/identity/create-identity.use-case';
import { initializeIdentityStore } from '#infrastructure/dependency-injection/initialize-identity-store';
import { initializeIdentities } from '#infrastructure/dependency-injection/initialize-identities';
import { PasswordScryptProviderAdapter } from '#infrastructure/cryptography/password-scrypt.provider.adapter';
import { createConnection, type Connection } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest';

describe('MongoDB identity persistence', () => {
  let database: MongoMemoryServer;
  let store: Awaited<ReturnType<typeof initializeIdentityStore>>;
  let observer: Connection;
  const input = {
    connection: 'Database',
    email: ' Local@Example.test ',
    password: 'synthetic-test-password',
  };
  const createIdentity = (input: CreateIdentityInput) =>
    initializeIdentities(store.repository).createIdentity.execute(input);
  const authenticateIdentity = (input: CreateIdentityInput) =>
    initializeIdentities(store.repository).authenticateIdentity.execute(input);

  beforeAll(async () => {
    database = await MongoMemoryServer.create({
      binary: { version: '8.0.38' },
    });
    observer = await createConnection(database.getUri(), {
      dbName: 'auth0_local',
    }).asPromise();
  }, 180000);
  beforeEach(async () => {
    store = await initializeIdentityStore(database.getUri());
    await store.repository.reset();
  });
  afterEach(async () => {
    await store?.close();
  });
  afterAll(async () => {
    await observer?.close();
    await database?.stop();
  });

  it('preserves credentials and subject across client reconnection', async () => {
    const created = await createIdentity(input);
    const stored = await observer.collection('identities').findOne({});
    expect(stored).not.toHaveProperty('password');
    expect(stored?.passwordHash).not.toContain(input.password);
    await store.close();
    store = await initializeIdentityStore(database.getUri());
    expect(
      await authenticateIdentity({
        ...input,
        email: 'local@example.test',
      }),
    ).toEqual(created);
    expect(
      await authenticateIdentity({
        ...input,
        password: 'wrong',
      }),
    ).toBeNull();
  });

  it('reads existing driver-written records without changing their shape', async () => {
    const legacy = {
      subject: 'auth0|c3a808bb-e26f-486c-a957-c8b88467965b',
      connection: input.connection,
      email: input.email,
      normalizedEmail: 'local@example.test',
      passwordHash: await new PasswordScryptProviderAdapter().hashPassword(
        input.password,
      ),
    };
    const collection = observer.collection('identities');
    const { insertedId } = await collection.insertOne(legacy);
    expect(await authenticateIdentity(input)).toEqual({
      subject: legacy.subject,
      connection: legacy.connection,
      email: legacy.email,
    });
    const stored = await collection.findOne({ _id: insertedId });
    expect(stored).toEqual({ ...legacy, _id: insertedId });
  });

  it('keeps store connections independent when one is closed', async () => {
    const other = await initializeIdentityStore(database.getUri());
    try {
      const created = await createIdentity(input);
      await store.close();
      expect(
        await initializeIdentities(
          other.repository,
        ).authenticateIdentity.execute(input),
      ).toEqual(created);
    } finally {
      await other.close();
    }
  });

  it('atomically rejects normalized duplicates but allows another connection', async () => {
    const results = await Promise.allSettled([
      createIdentity(input),
      createIdentity({
        ...input,
        email: 'local@example.test',
      }),
    ]);
    expect(
      results.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    const failure = results.find((result) => result.status === 'rejected');
    expect(failure?.status === 'rejected' && failure.reason).toBeInstanceOf(
      DuplicateIdentityError,
    );
    const other = await createIdentity({
      ...input,
      connection: 'Other',
    });
    expect(
      await authenticateIdentity({
        ...input,
        connection: 'Other',
      }),
    ).toEqual(other);
    expect(await observer.collection('identities').countDocuments()).toBe(2);
  });

  it('resets only identities and persists the deletion after reconnecting', async () => {
    await createIdentity(input);
    const consumer = observer.collection('consumer_data');
    await consumer.insertOne({ marker: 'synthetic-consumer-state' });
    await store.close();
    expect(
      await resetIdentities(['--confirm'], { MONGODB_URI: database.getUri() }),
    ).toBe(1);
    store = await initializeIdentityStore(database.getUri());
    expect(await authenticateIdentity(input)).toBeNull();
    expect(
      await consumer.findOne({ marker: 'synthetic-consumer-state' }),
    ).not.toBeNull();
    expect(await store.repository.reset()).toBe(0);
  });

  it('reports corrupt records and database failures instead of credential mismatch', async () => {
    await observer.collection('identities').insertOne({
      connection: input.connection,
      normalizedEmail: 'local@example.test',
      email: input.email,
      subject: 'invalid',
      passwordHash: 'plaintext',
    });
    await expect(authenticateIdentity(input)).rejects.toThrow(
      'Invalid stored identity',
    );
    await store.close();
    await expect(authenticateIdentity(input)).rejects.toThrow();
  });
});
