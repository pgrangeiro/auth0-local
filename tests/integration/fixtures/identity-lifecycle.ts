import { getDatabaseUri } from '#infrastructure/config/mongodb.config';
import { initializeIdentityStore } from '#infrastructure/dependency-injection/initialize-identity-store';
import { initializeIdentities } from '#infrastructure/dependency-injection/initialize-identities';
import { createConnection } from 'mongoose';
import assert from 'node:assert/strict';

const mode = process.argv[2];
assert(
  ['create', 'verify', 'verify-reset', 'verify-signup'].includes(mode ?? ''),
  'Invalid fixture mode',
);
const uri = getDatabaseUri(process.env);
const store = await initializeIdentityStore(uri);
const { createIdentity, authenticateIdentity } = initializeIdentities(
  store.repository,
);
const observer = createConnection(uri, { dbName: 'auth0_local' });
try {
  await observer.asPromise();
  const consumer = observer.collection('consumer_fixture');
  const input = {
    connection: 'fixture',
    email: 'fixture@example.test',
    password: 'synthetic-test-password',
  };
  if (mode === 'create') {
    const identity = await createIdentity.execute(input);
    await consumer.insertOne({
      marker: 'preserved',
      subject: identity.subject,
    });
  } else if (mode === 'verify-signup') {
    const identity = await authenticateIdentity.execute({
      connection: 'fixture',
      email: 'signup@example.test',
      password: 'synthetic-signup-password',
    });
    assert(identity);
    const credentials = await store.repository.find(
      'fixture',
      'signup@example.test',
    );
    assert.equal(
      JSON.stringify(credentials?.userMetadata) ===
        JSON.stringify({
          nested: { value: 'synthetic' },
          signupGrant: 'synthetic-grant-sentinel',
        }),
      true,
    );
  } else {
    const sentinel = await consumer.findOne({ marker: 'preserved' });
    assert(sentinel);
    const identity = await authenticateIdentity.execute(input);
    if (mode === 'verify-reset') assert.equal(identity, null);
    else {
      assert(identity);
      assert.equal(identity.subject, sentinel.subject);
    }
  }
  console.log('Synthetic identity lifecycle check passed');
} finally {
  try {
    await store.close();
  } finally {
    await observer.close();
  }
}
