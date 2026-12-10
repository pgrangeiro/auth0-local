import { buildApp as createApp } from '#infrastructure/api/app';
import {
  getHttpsConfig,
  type HttpsConfig,
} from '#infrastructure/config/https.config';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

const buildApp = (config: HttpsConfig) =>
  createApp(
    config,
    {
      async execute() {
        throw new Error('Unexpected signup');
      },
    },
    {
      audience: 'synthetic-audience',
      issue: {
        async execute() {
          throw new Error('Unexpected token request');
        },
      },
      jwks: { keys: [] },
    },
  );

describe('HTTPS readiness and CORS', () => {
  const directory = mkdtempSync(join(tmpdir(), 'auth0-local-tls-'));
  const certPath = join(directory, 'cert.pem');
  const keyPath = join(directory, 'key.pem');
  const origin = 'http://localhost:8081';
  let app: ReturnType<typeof buildApp>;
  let port: number;

  beforeAll(() => {
    execFileSync(
      'openssl',
      [
        'req',
        '-x509',
        '-newkey',
        'rsa:2048',
        '-nodes',
        '-keyout',
        keyPath,
        '-out',
        certPath,
        '-days',
        '1',
        '-subj',
        '/CN=localhost',
        '-addext',
        'subjectAltName=DNS:localhost',
      ],
      { stdio: 'ignore' },
    );
  });

  afterEach(async () => {
    if (app !== undefined) {
      await app.close();
    }
  });
  afterAll(() => rmSync(directory, { recursive: true, force: true }));

  const start = async () => {
    app = buildApp(
      getHttpsConfig({
        TLS_CERT_PATH: certPath,
        TLS_KEY_PATH: keyPath,
        ALLOWED_ORIGINS: origin,
      }),
    );
    await app.listen({ port: 0, host: '127.0.0.1' });
    const address = app.server.address();
    if (address === null || typeof address === 'string') {
      throw new Error('HTTPS server did not bind to a TCP port');
    }
    port = address.port;
  };

  it('preserves unsupported-route behavior before body parsing', async () => {
    app = buildApp(
      getHttpsConfig({
        TLS_CERT_PATH: certPath,
        TLS_KEY_PATH: keyPath,
        ALLOWED_ORIGINS: origin,
      }),
    );
    const unsupported = await app.inject({
      method: 'POST',
      url: '/unimplemented',
      headers: { origin, 'content-type': 'application/json' },
      payload: '{',
    });
    expect(unsupported.statusCode).toBe(404);
    expect(unsupported.body).toBe('');
    expect(unsupported.headers['access-control-allow-origin']).toBe(origin);

    const forbidden = await app.inject({
      method: 'POST',
      url: '/unimplemented',
      headers: {
        origin: 'http://untrusted.example',
        'content-type': 'application/json',
      },
      payload: '{',
    });
    expect(forbidden.statusCode).toBe(403);
  });

  it('does not introduce automatic HEAD or query-string readiness routes', async () => {
    app = buildApp(
      getHttpsConfig({ TLS_CERT_PATH: certPath, TLS_KEY_PATH: keyPath }),
    );
    expect(
      (await app.inject({ method: 'HEAD', url: '/health' })).statusCode,
    ).toBe(404);
    expect((await app.inject({ url: '/health?probe=true' })).statusCode).toBe(
      404,
    );
  });

  const send = (
    path: string,
    headers: Record<string, string> = {},
    method = 'GET',
    trusted = true,
    servername = 'localhost',
  ) =>
    new Promise<{
      status: number | undefined;
      headers: import('node:http').IncomingHttpHeaders;
      body: string;
    }>((resolve, reject) => {
      const req = request(
        {
          host: '127.0.0.1',
          port,
          path,
          headers,
          method,
          servername,
          ...(trusted ? { ca: readFileSync(certPath) } : {}),
        },
        (res) => {
          let body = '';
          res.setEncoding('utf8');
          res.on('data', (chunk: string) => {
            body += chunk;
          });
          res.on('end', () =>
            resolve({ status: res.statusCode, headers: res.headers, body }),
          );
        },
      );
      req.on('error', reject);
      req.end();
    });

  it('serves trusted HTTPS readiness without Origin', async () => {
    await start();
    const response = await send('/health');
    expect(response.status).toBe(200);
    expect(JSON.parse(response.body)).toEqual({ status: 'ok' });
    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('rejects an untrusted certificate and a mismatched hostname', async () => {
    await start();
    await expect(send('/health', {}, 'GET', false)).rejects.toThrow();
    await expect(
      send('/health', {}, 'GET', true, 'wrong.example'),
    ).rejects.toThrow();
  });

  it.each(['/dbconnections/signup', '/oauth/token'])(
    'permits preflight for %s',
    async (path) => {
      await start();
      const preflight = await send(
        path,
        {
          Origin: origin,
          'Access-Control-Request-Method': 'POST',
          'Access-Control-Request-Headers': 'content-TYPE',
        },
        'OPTIONS',
      );
      expect(preflight.status).toBe(204);
      expect(preflight.headers['access-control-allow-origin']).toBe(origin);
      expect(preflight.headers['access-control-allow-methods']).toBe('POST');
      expect(preflight.headers['access-control-allow-headers']).toBe(
        'Content-Type',
      );
      expect(
        preflight.headers['access-control-allow-credentials'],
      ).toBeUndefined();
      const response = await send(path, { Origin: origin }, 'POST');
      expect(response.status).toBe(400);
      expect(response.headers['access-control-allow-origin']).toBe(origin);
      expect(response.headers.vary).toBe('Origin');
    },
  );

  it.each(['http://untrusted.example', 'null'])(
    'rejects origin %s',
    async (untrustedOrigin) => {
      await start();
      const response = await send('/health', { Origin: untrustedOrigin });
      expect(response.status).toBe(403);
      expect(response.headers['access-control-allow-origin']).toBeUndefined();
    },
  );

  it.each([
    { 'Access-Control-Request-Method': 'GET' },
    {
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'Authorization',
    },
  ])('rejects unsupported preflight requests', async (headers) => {
    await start();
    expect(
      (await send('/oauth/token', { Origin: origin, ...headers }, 'OPTIONS'))
        .status,
    ).toBe(403);
  });

  it('fails before listening for missing or malformed TLS files', () => {
    const config = getHttpsConfig({
      TLS_CERT_PATH: certPath,
      TLS_KEY_PATH: keyPath,
    });
    expect(() =>
      buildApp({
        ...config,
        certPath: join(directory, 'missing'),
      }),
    ).toThrow();
    const malformed = join(directory, 'malformed.pem');
    writeFileSync(malformed, 'not a certificate');
    expect(() => buildApp({ ...config, certPath: malformed })).toThrow();
    const differentKey = join(directory, 'different-key.pem');
    execFileSync('openssl', ['genrsa', '-out', differentKey, '2048'], {
      stdio: 'ignore',
    });
    expect(() => buildApp({ ...config, keyPath: differentKey })).toThrow();
  });
});
