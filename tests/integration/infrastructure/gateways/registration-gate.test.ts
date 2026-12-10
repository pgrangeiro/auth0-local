import { getRegistrationGateUrl } from '#infrastructure/config/registration-gate.config';
import { RegistrationGateHttpProviderAdapter } from '#infrastructure/gateways/registration-gate-http.provider.adapter';
import { execFile, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { createServer as createHttpsServer } from 'node:https';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const input = {
  signupEmail: 'synthetic@example.test',
  password: 'synthetic-password',
  client_id: 'synthetic-client',
  user_metadata: { nested: true },
};

describe('registration gate HTTP adapter', () => {
  let base: string;
  let received = '';
  let redirected = 0;
  const server = createServer((request, response) => {
    let body = '';
    request.setEncoding('utf8');
    request.on('data', (chunk: string) => {
      body += chunk;
    });
    request.on('end', () => {
      received = body;
      if (request.url === '/redirect') {
        response.writeHead(302, { location: '/target' }).end();
      } else if (request.url === '/target') {
        redirected++;
        response.writeHead(204).end();
      } else if (request.url === '/timeout') {
        setTimeout(() => response.writeHead(204).end(), 5500);
      } else {
        response.writeHead(Number(request.url?.slice(1)) || 500).end();
      }
    });
  });
  beforeAll(async () => {
    await new Promise<void>((resolve) =>
      server.listen(0, '127.0.0.1', resolve),
    );
    const address = server.address();
    if (!address || typeof address === 'string')
      throw new Error('Missing gate address');
    base = `http://127.0.0.1:${address.port}`;
  });
  afterAll(async () => {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  });
  it('sends the exact payload and only accepts 204', async () => {
    expect(
      await new RegistrationGateHttpProviderAdapter(`${base}/204`).check(input),
    ).toBe('confirmed');
    expect(JSON.parse(received)).toEqual(input);
    expect(
      await new RegistrationGateHttpProviderAdapter(`${base}/200`).check(input),
    ).toBe('unavailable');
  });
  it.each([
    [400, 'rejected'],
    [403, 'rejected'],
    [408, 'unavailable'],
    [429, 'unavailable'],
    [500, 'unavailable'],
  ] as const)('maps status %s', async (status, outcome) => {
    expect(
      await new RegistrationGateHttpProviderAdapter(`${base}/${status}`).check(
        input,
      ),
    ).toBe(outcome);
  });
  it('does not follow redirects or retry connection failures', async () => {
    expect(
      await new RegistrationGateHttpProviderAdapter(`${base}/redirect`).check(
        input,
      ),
    ).toBe('unavailable');
    expect(redirected).toBe(0);
    expect(
      await new RegistrationGateHttpProviderAdapter(
        'http://127.0.0.1:1/',
      ).check(input),
    ).toBe('unavailable');
  });
  it('reports a finite timeout', async () => {
    expect(
      await new RegistrationGateHttpProviderAdapter(`${base}/timeout`).check(
        input,
      ),
    ).toBe('timeout');
  }, 8000);
});

describe('registration gate configuration and TLS', () => {
  const dir = mkdtempSync(join(tmpdir(), 'auth0-gate-tls-'));
  const cert = join(dir, 'cert.pem');
  const key = join(dir, 'key.pem');
  let server: ReturnType<typeof createHttpsServer>;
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
    server = createHttpsServer(
      { key: readFileSync(key), cert: readFileSync(cert) },
      (_request, response) => response.writeHead(204).end(),
    );
    await new Promise<void>((resolve) =>
      server.listen(0, '127.0.0.1', resolve),
    );
    const address = server.address();
    if (!address || typeof address === 'string')
      throw new Error('Missing TLS gate address');
    port = address.port;
  });
  afterAll(async () => {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
    rmSync(dir, { recursive: true, force: true });
  });
  it('rejects malformed configuration', () => {
    for (const value of [
      '',
      'file:///test',
      'https://user:pass@example.test/',
      'https://example.test/#fragment',
    ]) {
      expect(() =>
        getRegistrationGateUrl({ REGISTRATION_GATE_URL: value }),
      ).toThrow('REGISTRATION_GATE_URL');
    }
    expect(
      getRegistrationGateUrl({
        REGISTRATION_GATE_URL: 'http://localhost:3000/check',
      }),
    ).toBe('http://localhost:3000/check');
  });
  it('rejects untrusted TLS and verifies a trusted certificate and hostname', async () => {
    expect(
      await new RegistrationGateHttpProviderAdapter(
        `https://localhost:${port}/`,
      ).check(input),
    ).toBe('unavailable');
    const script = `import { RegistrationGateHttpProviderAdapter } from '#infrastructure/gateways/registration-gate-http.provider.adapter'; const p = new RegistrationGateHttpProviderAdapter(process.argv[1]); console.log(await p.check(${JSON.stringify(input)}));`;
    const execute = promisify(execFile);
    const opts = { env: { ...process.env, NODE_EXTRA_CA_CERTS: cert } };
    const trusted = await execute(
      process.execPath,
      [
        '--conditions=development',
        '--input-type=module',
        '-e',
        script,
        `https://localhost:${port}/`,
      ],
      opts,
    );
    expect(trusted.stdout.trim()).toBe('confirmed');
    const wrongHost = await execute(
      process.execPath,
      [
        '--conditions=development',
        '--input-type=module',
        '-e',
        script,
        `https://127.0.0.1:${port}/`,
      ],
      opts,
    );
    expect(wrongHost.stdout.trim()).toBe('unavailable');
  });
});
