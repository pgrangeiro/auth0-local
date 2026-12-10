import { resetIdentities } from '#src/cli/reset-identities';
import {
  authenticateIdentity,
  createIdentity,
  DuplicateIdentityError,
} from '#src/identities/identity';
import { connectIdentityStore } from '#src/persistence/mongodb';
import { hashPassword } from '#src/identities/password';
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
  let store: Awaited<ReturnType<typeof connectIdentityStore>>;
  let observer: Connection;
  const input = {
    connection: 'Database',
    email: ' Local@Example.test ',
    password: 'synthetic-test-password',
  };

  beforeAll(async () => {
    database = await MongoMemoryServer.create({
      binary: { version: '8.0.38' },
    });
    observer = await createConnection(database.getUri(), {
      dbName: 'auth0_local',
    }).asPromise();
  }, 180000);
  beforeEach(async () => {
    store = await connectIdentityStore(database.getUri());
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
    const created = await createIdentity(store.repository, input);
    const stored = await observer
      .collection('identities')
      .findOne({});
    expect(stored).not.toHaveProperty('password');
    expect(stored?.passwordHash).not.toContain(input.password);
    await store.close();
    store = await connectIdentityStore(database.getUri());
    expect(
      await authenticateIdentity(store.repository, {
        ...input,
        email: 'local@example.test',
      }),
    ).toEqual(created);
    expect(
      await authenticateIdentity(store.repository, {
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
      passwordHash: await hashPassword(input.password),
    };
    const collection = observer.collection('identities');
    const { insertedId } = await collection.insertOne(legacy);
    expect(await authenticateIdentity(store.repository, input)).toEqual({
      subject: legacy.subject,
      connection: legacy.connection,
      email: legacy.email,
    });
    const stored = await collection.findOne({ _id: insertedId });
    expect(stored).toEqual({ ...legacy, _id: insertedId });
  });

  it('keeps store connections independent when one is closed', async () => {
    const other = await connectIdentityStore(database.getUri());
    try {
      const created = await createIdentity(store.repository, input);
      await store.close();
      expect(await authenticateIdentity(other.repository, input)).toEqual(created);
    } finally {
      await other.close();
    }
  });

  it('atomically rejects normalized duplicates but allows another connection', async () => {
    const results = await Promise.allSettled([
      createIdentity(store.repository, input),
      createIdentity(store.repository, {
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
    const other = await createIdentity(store.repository, {
      ...input,
      connection: 'Other',
    });
    expect(
      await authenticateIdentity(store.repository, {
        ...input,
        connection: 'Other',
      }),
    ).toEqual(other);
    expect(
      await observer
        .collection('identities')
        .countDocuments(),
    ).toBe(2);
  });

  it('resets only identities and persists the deletion after reconnecting', async () => {
    await createIdentity(store.repository, input);
    const consumer = observer.collection('consumer_data');
    await consumer.insertOne({ marker: 'synthetic-consumer-state' });
    await store.close();
    expect(
      await resetIdentities(['--confirm'], { MONGODB_URI: database.getUri() }),
    ).toBe(1);
    store = await connectIdentityStore(database.getUri());
    expect(await authenticateIdentity(store.repository, input)).toBeNull();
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
    await expect(authenticateIdentity(store.repository, input)).rejects.toThrow(
      'Invalid stored identity',
    );
    await store.close();
    await expect(
      authenticateIdentity(store.repository, input),
    ).rejects.toThrow();
  });
});
