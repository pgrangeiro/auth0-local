import { initializeSigningKey } from '#infrastructure/dependency-injection/initialize-signing-key';
import { resetIdentities } from '#infrastructure/cli/reset-identities';
import { createLocalJWKSet, errors, jwtVerify } from 'jose';
import { createConnection, type Connection } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import {
  constants,
  createPublicKey,
  generateKeyPairSync,
  verify,
} from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const issuer = 'https://localhost:8443/';
const audience = 'https://api.example.test';

describe('persistent signing key', () => {
  let database: MongoMemoryServer;
  let observer: Connection;

  beforeAll(async () => {
    database = await MongoMemoryServer.create({
      binary: { version: '8.0.38' },
    });
    observer = await createConnection(database.getUri(), {
      dbName: 'auth0_local',
    }).asPromise();
  }, 180000);
  afterAll(async () => {
    await observer?.close();
    await database?.stop();
  });

  it('converges on one key, verifies signatures, and survives identity reset', async () => {
    const [first, second, third] = await Promise.all([
      initializeSigningKey(database.getUri(), issuer, audience),
      initializeSigningKey(database.getUri(), issuer, audience),
      initializeSigningKey(database.getUri(), issuer, audience),
    ]);
    expect(first?.publicKeys()).toEqual(second?.publicKeys());
    expect(second?.publicKeys()).toEqual(third?.publicKeys());
    expect(await observer.collection('signing_keys').countDocuments()).toBe(1);
    if (!first) throw new Error('Missing signing provider');
    const jwks = first.publicKeys();
    expect(jwks.keys).toHaveLength(1);
    const publicKey = jwks.keys[0];
    if (!publicKey?.n || !publicKey.e) throw new Error('Missing public key');
    expect(publicKey).toMatchObject({
      kty: 'RSA',
      alg: 'RS256',
      use: 'sig',
      kid: expect.any(String),
    });
    for (const field of ['d', 'p', 'q', 'dp', 'dq', 'qi', 'oth'])
      expect(publicKey).not.toHaveProperty(field);
    const issuedAt = Math.floor(Date.now() / 1000);
    const token = await first.sign({
      subject: 'auth0|synthetic-subject',
      issuedAt,
      expiresAt: issuedAt + 3600,
      tokenId: 'synthetic-token-id',
    });
    const keySet = createLocalJWKSet(jwks);
    const verified = await jwtVerify(token, keySet, {
      issuer,
      audience,
      algorithms: ['RS256'],
    });
    expect(verified.payload).toMatchObject({
      sub: 'auth0|synthetic-subject',
      iss: issuer,
      aud: audience,
      iat: issuedAt,
      exp: issuedAt + 3600,
      jti: 'synthetic-token-id',
    });
    const parts = token.split('.');
    if (!parts[0] || !parts[1] || !parts[2])
      throw new Error('Invalid synthetic token');
    const nodeKey = createPublicKey({
      key: { kty: 'RSA', n: publicKey.n, e: publicKey.e },
      format: 'jwk',
    });
    expect(
      verify(
        'RSA-SHA256',
        Buffer.from(`${parts[0]}.${parts[1]}`),
        { key: nodeKey, padding: constants.RSA_PKCS1_PADDING },
        Buffer.from(parts[2], 'base64url'),
      ),
    ).toBe(true);
    const alteredSignature = Buffer.from(parts[2], 'base64url');
    alteredSignature[0] = (alteredSignature[0] ?? 0) ^ 1;
    await expect(
      jwtVerify(
        `${parts[0]}.${parts[1]}.${alteredSignature.toString('base64url')}`,
        keySet,
        { issuer, audience, algorithms: ['RS256'] },
      ),
    ).rejects.toBeInstanceOf(errors.JWSSignatureVerificationFailed);
    await expect(
      jwtVerify(token, keySet, {
        issuer: 'https://wrong.example/',
        audience,
        algorithms: ['RS256'],
      }),
    ).rejects.toThrow();
    await expect(
      jwtVerify(token, keySet, {
        issuer,
        audience: 'wrong',
        algorithms: ['RS256'],
      }),
    ).rejects.toThrow();
    await expect(
      jwtVerify(token, keySet, { issuer, audience, algorithms: ['PS256'] }),
    ).rejects.toThrow();
    await expect(
      jwtVerify(token, keySet, {
        issuer,
        audience,
        algorithms: ['RS256'],
        currentDate: new Date((issuedAt + 3600) * 1000),
      }),
    ).rejects.toThrow();
    const otherDatabase = await MongoMemoryServer.create({
      binary: { version: '8.0.38' },
    });
    try {
      const other = await initializeSigningKey(
        otherDatabase.getUri(),
        issuer,
        audience,
      );
      await expect(
        jwtVerify(token, createLocalJWKSet(other.publicKeys()), {
          issuer,
          audience,
        }),
      ).rejects.toThrow();
    } finally {
      await otherDatabase.stop();
    }
    expect(
      await resetIdentities(['--confirm'], { MONGODB_URI: database.getUri() }),
    ).toBe(0);
    const restarted = await initializeSigningKey(
      database.getUri(),
      issuer,
      audience,
    );
    expect(restarted.publicKeys()).toEqual(jwks);
    await expect(
      jwtVerify(token, createLocalJWKSet(restarted.publicKeys()), {
        issuer,
        audience,
      }),
    ).resolves.toBeDefined();
  }, 180000);

  it('fails rather than replacing an existing corrupt key', async () => {
    const keys = observer.collection<{ _id: string; privateKey: string }>(
      'signing_keys',
    );
    await keys.updateOne(
      { _id: 'active' },
      { $set: { privateKey: 'not-a-key' } },
    );
    await expect(
      initializeSigningKey(database.getUri(), issuer, audience),
    ).rejects.toThrow();
    const stored = await keys.findOne({ _id: 'active' });
    expect(stored?.privateKey).toBe('not-a-key');
  });

  it('rejects an undersized existing RSA key', async () => {
    const { privateKey } = generateKeyPairSync('rsa', {
      modulusLength: 1024,
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      publicKeyEncoding: { type: 'spki', format: 'pem' },
    });
    const keys = observer.collection<{ _id: string; privateKey: string }>(
      'signing_keys',
    );
    await keys.updateOne({ _id: 'active' }, { $set: { privateKey } });
    await expect(
      initializeSigningKey(database.getUri(), issuer, audience),
    ).rejects.toThrow('Invalid signing key');
  });

  it('fails when the signing key database is unavailable', async () => {
    await expect(
      initializeSigningKey('mongodb://127.0.0.1:1', issuer, audience),
    ).rejects.toThrow();
  }, 10000);
});
