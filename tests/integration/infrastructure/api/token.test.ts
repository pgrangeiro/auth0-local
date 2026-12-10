import { buildApp } from '#infrastructure/api/app';
import { getHttpsConfig } from '#infrastructure/config/https.config';
import { initializeIdentities } from '#infrastructure/dependency-injection/initialize-identities';
import { initializeIdentityStore } from '#infrastructure/dependency-injection/initialize-identity-store';
import { initializeSigningKey } from '#infrastructure/dependency-injection/initialize-signing-key';
import { IssueAccessTokenUseCase } from '#domain/access-token/issue-access-token.use-case';
import { SignupUseCase } from '#domain/identity/signup.use-case';
import {
  createLocalJWKSet,
  createRemoteJWKSet,
  jwtVerify,
  type JSONWebKeySet,
} from 'jose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { get } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const audience = 'https://api.example.test';
const issuer = 'https://localhost:8443/';
const input = {
  grant_type: 'password',
  client_id: 'synthetic-client',
  audience,
  username: ' User@Example.test ',
  password: ' synthetic-password ',
};

describe('password grant over HTTPS', () => {
  const directory = mkdtempSync(join(tmpdir(), 'auth0-token-tls-'));
  const cert = join(directory, 'cert.pem');
  const key = join(directory, 'key.pem');
  let database: MongoMemoryServer;
  let store: Awaited<ReturnType<typeof initializeIdentityStore>>;
  let app: ReturnType<typeof buildApp>;
  let subject: string;
  let port: number;

  beforeAll(async () => {
    execFileSync(
      'openssl',
      [
        'req',
        '-x509',
        '-newkey',
        'rsa:2048',
        '-nodes',
        '-keyout',
        key,
        '-out',
        cert,
        '-days',
        '1',
        '-subj',
        '/CN=localhost',
        '-addext',
        'subjectAltName=DNS:localhost',
      ],
      { stdio: 'ignore' },
    );
    database = await MongoMemoryServer.create({
      binary: { version: '8.0.38' },
    });
    store = await initializeIdentityStore(database.getUri());
    const identities = initializeIdentities(store.repository);
    subject = (
      await identities.createIdentity.execute({
        connection: 'Database',
        email: input.username,
        password: input.password,
      })
    ).subject;
    await identities.createIdentity.execute({
      connection: 'Other',
      email: 'other@example.test',
      password: input.password,
    });
    const signer = await initializeSigningKey(
      database.getUri(),
      issuer,
      audience,
    );
    app = buildApp(
      getHttpsConfig({
        TLS_CERT_PATH: cert,
        TLS_KEY_PATH: key,
        ALLOWED_ORIGINS: 'http://localhost:8081',
      }),
      new SignupUseCase(
        { check: async () => 'confirmed' },
        identities.createIdentity,
      ),
      {
        issue: new IssueAccessTokenUseCase(
          identities.authenticateIdentity,
          signer,
          'Database',
          3600,
        ),
        audience,
        jwks: signer.publicKeys(),
      },
    );
    await app.listen({ port: 0, host: '127.0.0.1' });
    const address = app.server.address();
    if (!address || typeof address === 'string')
      throw new Error('HTTPS server did not bind');
    port = address.port;
  }, 180000);

  afterAll(async () => {
    await app?.close();
    await store?.close();
    await database?.stop();
    rmSync(directory, { recursive: true, force: true });
  });

  const getJwks = (trusted: boolean, servername = 'localhost') =>
    new Promise<JSONWebKeySet>((resolve, reject) => {
      const req = get(
        {
          hostname: '127.0.0.1',
          servername,
          port,
          path: '/.well-known/jwks.json',
          ...(trusted ? { ca: readFileSync(cert) } : {}),
        },
        (response) => {
          let body = '';
          response.setEncoding('utf8');
          response.on('data', (chunk: string) => {
            body += chunk;
          });
          response.on('error', reject);
          response.on('end', () => {
            if (response.statusCode !== 200)
              return reject(new Error('JWKS request failed'));
            resolve(JSON.parse(body) as JSONWebKeySet);
          });
        },
      );
      req.on('error', reject);
    });

  it('issues distinct verifiable tokens for JSON and form requests', async () => {
    const first = await app.inject({
      method: 'POST',
      url: '/oauth/token',
      headers: { origin: 'http://localhost:8081' },
      payload: input,
    });
    expect(first.statusCode).toBe(200);
    expect(first.headers['cache-control']).toBe('no-store');
    expect(first.headers.pragma).toBe('no-cache');
    expect(first.headers['access-control-allow-origin']).toBe(
      'http://localhost:8081',
    );
    const firstBody = first.json<{
      access_token: string;
      token_type: string;
      expires_in: number;
    }>();
    expect(firstBody.token_type).toBe('Bearer');
    expect(firstBody.expires_in).toBe(3600);
    expect(firstBody.access_token.length).toBeGreaterThan(0);
    const form = await app.inject({
      method: 'POST',
      url: '/oauth/token',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      payload: new URLSearchParams(input).toString(),
    });
    expect(form.statusCode).toBe(200);
    const secondToken = form.json<{ access_token: string }>().access_token;
    expect(secondToken === firstBody.access_token).toBe(false);
    const jwks = await getJwks(true);
    const verifyOptions = { issuer, audience, algorithms: ['RS256'] };
    const firstVerified = await jwtVerify(
      firstBody.access_token,
      createLocalJWKSet(jwks),
      verifyOptions,
    );
    const secondVerified = await jwtVerify(
      secondToken,
      createLocalJWKSet(jwks),
      verifyOptions,
    );
    expect(firstVerified.payload.sub).toBe(subject);
    expect(firstVerified.payload.jti).not.toBe(secondVerified.payload.jti);
    expect(firstVerified.protectedHeader.kid).toBe(jwks.keys[0]?.kid);
    expect(firstVerified.payload.exp).toBe(
      (firstVerified.payload.iat ?? 0) + 3600,
    );
    expect(firstVerified.payload).not.toHaveProperty('password');
    expect(firstVerified.payload).not.toHaveProperty('user_metadata');
    await expect(
      jwtVerify(
        firstBody.access_token,
        createRemoteJWKSet(new URL('http://127.0.0.1:1/.well-known/jwks.json')),
        verifyOptions,
      ),
    ).rejects.toThrow();
    await expect(getJwks(false)).rejects.toThrow();
    await expect(getJwks(true, 'wrong.example')).rejects.toThrow();
  });

  it('rejects invalid requests, unsupported grants and scopes without access tokens', async () => {
    const cases = [
      {
        payload: { ...input, grant_type: 'refresh_token' },
        error: 'unsupported_grant_type',
      },
      { payload: { ...input, audience: 'wrong' }, error: 'invalid_request' },
      { payload: { ...input, client_id: ' ' }, error: 'invalid_request' },
      { payload: { ...input, password: '' }, error: 'invalid_request' },
      { payload: { ...input, scope: 'openid' }, error: 'invalid_scope' },
      { payload: { ...input, scope: ' ' }, error: 'invalid_scope' },
      {
        payload: { ...input, username: 'other@example.test' },
        error: 'invalid_grant',
      },
      {
        payload: { ...input, username: 'missing@example.test' },
        error: 'invalid_grant',
      },
      { payload: { ...input, password: 'wrong' }, error: 'invalid_grant' },
    ];
    for (const { payload, error } of cases) {
      const response = await app.inject({
        method: 'POST',
        url: '/oauth/token',
        payload,
      });
      expect(response.statusCode).toBe(400);
      expect(response.json()).toMatchObject({ error });
      expect(response.json()).not.toHaveProperty('access_token');
      expect(response.headers['cache-control']).toBe('no-store');
    }
    const duplicate = await app.inject({
      method: 'POST',
      url: '/oauth/token',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      payload: `${new URLSearchParams(input)}&client_id=other`,
    });
    expect(duplicate.statusCode).toBe(400);
    expect(duplicate.json()).toMatchObject({ error: 'invalid_request' });
    const duplicateJson = await app.inject({
      method: 'POST',
      url: '/oauth/token',
      headers: { 'content-type': 'application/json' },
      payload: `{"grant_type":"password","client_id":"first","client_id":"second","audience":"${audience}","username":"user@example.test","password":"synthetic"}`,
    });
    expect(duplicateJson.statusCode).toBe(400);
    expect(duplicateJson.json()).toMatchObject({ error: 'invalid_request' });
    const malformed = await app.inject({
      method: 'POST',
      url: '/oauth/token',
      headers: { 'content-type': 'application/json' },
      payload: '{',
    });
    expect(malformed.statusCode).toBe(400);
    expect(malformed.json()).toMatchObject({ error: 'invalid_request' });
    const forbidden = await app.inject({
      method: 'POST',
      url: '/oauth/token',
      headers: { origin: 'http://untrusted.example' },
      payload: input,
    });
    expect(forbidden.statusCode).toBe(403);
  });

  it('surfaces signing failures without exposing errors or credentials', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const failingApp = buildApp(
      getHttpsConfig({ TLS_CERT_PATH: cert, TLS_KEY_PATH: key }),
      {
        execute: async () => {
          throw new Error('Unexpected signup');
        },
      },
      {
        issue: {
          execute: async () => {
            throw new Error('synthetic-secret');
          },
        },
        audience,
        jwks: { keys: [] },
      },
    );
    try {
      const response = await failingApp.inject({
        method: 'POST',
        url: '/oauth/token',
        payload: input,
      });
      expect(response.statusCode).toBe(500);
      expect(response.json()).toMatchObject({ error: 'server_error' });
      expect(response.body).not.toContain('synthetic-secret');
      expect(response.body).not.toContain(input.password);
      expect(log).toHaveBeenCalledWith('Token issuance failed');
    } finally {
      log.mockRestore();
      await failingApp.close();
    }
  });
});
