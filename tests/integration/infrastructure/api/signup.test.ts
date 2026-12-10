import { buildApp as createApp } from '#infrastructure/api/app';
import { getHttpsConfig } from '#infrastructure/config/https.config';
import { SignupUseCase } from '#domain/identity/signup.use-case';
import { DuplicateIdentityError } from '#domain/identity/duplicate-identity.error';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const buildApp = (
  config: Parameters<typeof createApp>[0],
  signup: Parameters<typeof createApp>[1],
) =>
  createApp(config, signup, {
    audience: 'synthetic-audience',
    issue: {
      async execute() {
        throw new Error('Unexpected token request');
      },
    },
    jwks: { keys: [] },
  });

describe('signup HTTP contract', () => {
  const directory = mkdtempSync(join(tmpdir(), 'auth0-signup-tls-'));
  const cert = join(directory, 'cert.pem');
  const key = join(directory, 'key.pem');
  beforeAll(() =>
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
      ],
      { stdio: 'ignore' },
    ),
  );
  afterAll(() => rmSync(directory, { recursive: true, force: true }));
  const payload = {
    client_id: 'synthetic-client',
    connection: 'Database',
    email: ' User@Example.test ',
    password: 'synthetic-password',
    user_metadata: JSON.parse(
      '{"nested":{"flag":true},"__proto__":{"value":1},"values":[1,null]}',
    ) as object,
  };

  it('validates input before the gate and preserves arbitrary metadata', async () => {
    const check = vi.fn(async () => 'confirmed' as const);
    const execute = vi.fn(async () => ({
      subject: 'auth0|synthetic',
      connection: payload.connection,
      email: payload.email,
    }));
    const app = buildApp(
      getHttpsConfig({
        TLS_CERT_PATH: cert,
        TLS_KEY_PATH: key,
        ALLOWED_ORIGINS: 'http://localhost:8081',
      }),
      new SignupUseCase({ check }, { execute }),
    );
    try {
      for (const invalid of [
        { ...payload, client_id: '' },
        { ...payload, client_id: ' ' },
        { ...payload, connection: ' ' },
        { ...payload, email: ' ' },
        { ...payload, password: '' },
        { ...payload, password: null },
        { ...payload, user_metadata: null },
        { ...payload, user_metadata: [] },
        { ...payload, user_metadata: 'invalid' },
        { ...payload, connection: 1 },
      ]) {
        expect(
          (
            await app.inject({
              method: 'POST',
              url: '/dbconnections/signup',
              payload: invalid,
            })
          ).statusCode,
        ).toBe(400);
      }
      expect(
        (
          await app.inject({
            method: 'POST',
            url: '/dbconnections/signup',
            headers: { 'content-type': 'application/xml' },
            payload: 'synthetic',
          })
        ).statusCode,
      ).toBe(415);
      expect(
        (
          await app.inject({
            method: 'POST',
            url: '/dbconnections/signup',
            headers: { 'content-type': 'application/json' },
            payload: JSON.stringify({
              ...payload,
              user_metadata: { large: 'x'.repeat(1_100_000) },
            }),
          })
        ).statusCode,
      ).toBe(413);
      expect(
        (
          await app.inject({
            method: 'POST',
            url: '/dbconnections/signup',
            headers: { 'content-type': 'application/json' },
            payload: '{',
          })
        ).statusCode,
      ).toBe(400);
      expect(
        (
          await app.inject({
            method: 'POST',
            url: '/dbconnections/signup',
            headers: { origin: 'http://untrusted.example' },
            payload,
          })
        ).statusCode,
      ).toBe(403);
      expect(check).not.toHaveBeenCalled();
      const response = await app.inject({
        method: 'POST',
        url: '/dbconnections/signup',
        headers: { origin: 'http://localhost:8081' },
        payload,
      });
      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({
        _id: 'auth0|synthetic',
        email: payload.email,
      });
      expect(response.headers['access-control-allow-origin']).toBe(
        'http://localhost:8081',
      );
      expect(check).toHaveBeenCalledWith({
        signupEmail: payload.email,
        user_metadata: payload.user_metadata,
      });
      const withoutMetadata = {
        client_id: payload.client_id,
        connection: payload.connection,
        email: payload.email,
        password: payload.password,
      };
      const omitted = await app.inject({
        method: 'POST',
        url: '/dbconnections/signup',
        payload: withoutMetadata,
      });
      expect(omitted.statusCode).toBe(200);
      expect(check).toHaveBeenLastCalledWith(
        expect.objectContaining({ user_metadata: {} }),
      );
      const whitespace = await app.inject({
        method: 'POST',
        url: '/dbconnections/signup',
        payload: { ...payload, client_id: ' synthetic-client ', password: ' ' },
      });
      expect(whitespace.statusCode).toBe(200);
      expect(check).toHaveBeenLastCalledWith({
        signupEmail: payload.email,
        user_metadata: payload.user_metadata,
      });
      expect(execute).toHaveBeenLastCalledWith(
        expect.objectContaining({ password: ' ' }),
      );
    } finally {
      await app.close();
    }
  });

  it.each([
    ['rejected', 403],
    ['unavailable', 502],
    ['timeout', 504],
  ] as const)(
    'maps gate %s without creating an identity',
    async (outcome, status) => {
      const execute = vi.fn();
      const app = buildApp(
        getHttpsConfig({ TLS_CERT_PATH: cert, TLS_KEY_PATH: key }),
        new SignupUseCase({ check: async () => outcome }, { execute }),
      );
      try {
        const response = await app.inject({
          method: 'POST',
          url: '/dbconnections/signup',
          payload,
        });
        expect(response.statusCode).toBe(status);
        expect(response.body).not.toContain(payload.password);
        expect(execute).not.toHaveBeenCalled();
      } finally {
        await app.close();
      }
    },
  );

  it('maps duplicate and unexpected creation failures after confirmation', async () => {
    const check = vi.fn(async () => 'confirmed' as const);
    const execute = vi.fn(async () => {
      throw new DuplicateIdentityError();
    });
    const app = buildApp(
      getHttpsConfig({ TLS_CERT_PATH: cert, TLS_KEY_PATH: key }),
      new SignupUseCase({ check }, { execute }),
    );
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(
        (
          await app.inject({
            method: 'POST',
            url: '/dbconnections/signup',
            payload,
          })
        ).statusCode,
      ).toBe(409);
      execute.mockRejectedValueOnce(new Error('synthetic-secret'));
      const failure = await app.inject({
        method: 'POST',
        url: '/dbconnections/signup',
        payload,
      });
      expect(failure.statusCode).toBe(500);
      expect(failure.body).not.toContain('synthetic-secret');
      expect(log).toHaveBeenCalledWith('Signup failed');
      expect(check).toHaveBeenCalledTimes(2);
    } finally {
      log.mockRestore();
      await app.close();
    }
  });
});
