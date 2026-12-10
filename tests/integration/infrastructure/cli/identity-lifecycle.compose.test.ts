import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { chmod, mkdtemp, readFile, rm } from 'node:fs/promises';
import { get, request } from 'node:https';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const execute = promisify(execFile);

describe('Compose identity lifecycle', () => {
  const mode = process.env.COMPOSE_MODE ?? 'compiled';
  const project = `auth0-test-${mode}-${randomUUID()}`;
  const files = [
    '-f',
    'compose.yaml',
    '-f',
    'tests/integration/fixtures/compose.gate.yaml',
  ];
  const node = ['node'];
  let directory: string | undefined;
  let environment: NodeJS.ProcessEnv | undefined;
  let certificate: Buffer;

  const compose = (args: readonly string[]) => {
    if (!environment)
      throw new Error('Compose test environment is not initialized');
    const command =
      process.platform === 'darwin'
        ? ['docker-compose']
        : ['docker', 'compose'];
    const [executable, ...prefix] = command;
    if (!executable) throw new Error('Compose command is missing');
    return execute(
      executable,
      [...prefix, '--env-file', '/dev/null', ...files, ...args],
      {
        env: environment,
        timeout: 180000,
      },
    );
  };

  const fixture = (
    operation: 'create' | 'verify' | 'verify-reset' | 'verify-signup',
  ) =>
    compose([
      'run',
      '--rm',
      '--no-deps',
      '-v',
      `${resolve('tests/integration/fixtures/identity-lifecycle.ts')}:/app/identity-lifecycle.ts:ro`,
      'app',
      ...node,
      '/app/identity-lifecycle.ts',
      operation,
    ]);

  const readiness = () =>
    new Promise<{ statusCode: number | undefined; body: string }>(
      (resolve, reject) => {
        const request = get(
          {
            hostname: '127.0.0.1',
            servername: 'localhost',
            port: 8443,
            path: '/health',
            ca: certificate,
            timeout: 2000,
          },
          (response) => {
            let body = '';
            response.setEncoding('utf8');
            response.on('data', (chunk: string) => {
              body += chunk;
            });
            response.on('error', reject);
            response.on('end', () =>
              resolve({ statusCode: response.statusCode, body }),
            );
          },
        );
        request.on('timeout', () =>
          request.destroy(new Error('HTTPS readiness request timed out')),
        );
        request.on('error', reject);
      },
    );

  const signup = (email: string) =>
    new Promise<{ status: number | undefined; body: string }>(
      (resolve, reject) => {
        const req = request(
          {
            hostname: '127.0.0.1',
            servername: 'localhost',
            port: 8443,
            path: '/dbconnections/signup',
            method: 'POST',
            ca: certificate,
            headers: { 'content-type': 'application/json' },
            timeout: 5000,
          },
          (response) => {
            let body = '';
            response.setEncoding('utf8');
            response.on('data', (chunk: string) => {
              body += chunk;
            });
            response.on('error', reject);
            response.on('end', () =>
              resolve({ status: response.statusCode, body }),
            );
          },
        );
        req.on('timeout', () =>
          req.destroy(new Error('Signup request timed out')),
        );
        req.on('error', reject);
        req.end(
          JSON.stringify({
            client_id: 'synthetic-client',
            connection: 'fixture',
            email,
            password: 'synthetic-signup-password',
            user_metadata: { nested: { value: 'synthetic' } },
          }),
        );
      },
    );

  const expectReady = () =>
    vi.waitFor(
      async () => {
        expect(await readiness()).toEqual({
          statusCode: 200,
          body: '{"status":"ok"}',
        });
      },
      { timeout: 30000, interval: 250 },
    );

  beforeAll(async () => {
    if (!['compiled', 'development'].includes(mode)) {
      throw new Error('COMPOSE_MODE must be compiled or development');
    }
    if (!process.getgid) throw new Error('Compose tests require a Unix host');
    if (mode === 'development') {
      files.push('-f', 'compose.dev.yaml');
      node.push('--conditions=development');
    }
    directory = await mkdtemp(
      join(resolve('node_modules'), 'auth0-compose-tls-'),
    );
    const certPath = join(directory, 'cert.pem');
    const keyPath = join(directory, 'key.pem');
    await execute('openssl', [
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
      'subjectAltName=DNS:localhost,IP:127.0.0.1',
    ]);
    await chmod(keyPath, 0o640);
    certificate = await readFile(certPath);
    environment = {
      ...process.env,
      COMPOSE_PROJECT_NAME: project,
      TLS_CERT_PATH: certPath,
      TLS_KEY_PATH: keyPath,
      TLS_GID: String(process.getgid()),
      ALLOWED_ORIGINS: '',
      REGISTRATION_GATE_URL: 'http://gate:3000/check',
    };
    await compose(['up', '--build', '--detach']);
    await expectReady();
  });

  afterAll(async () => {
    try {
      if (environment) await compose(['down', '--volumes', '--rmi', 'local']);
    } finally {
      if (directory) await rm(directory, { recursive: true, force: true });
    }
  });

  it('preserves identity state across recreation and resets only confirmed identities', async () => {
    const created = await signup('signup@example.test');
    expect(created.status).toBe(200);
    expect(JSON.parse(created.body)).toEqual({
      _id: expect.stringMatching(/^auth0\|/),
      email: 'signup@example.test',
    });
    expect((await signup('denied@example.test')).status).toBe(403);
    await fixture('create');
    await compose(['stop', 'app', 'mongodb']);
    await compose(['rm', '--force', 'app', 'mongodb']);
    await compose(['up', '--detach']);
    await expectReady();
    await fixture('verify');
    await fixture('verify-signup');

    const reset = [
      'run',
      '--rm',
      '--no-deps',
      'app',
      ...node,
      mode === 'development'
        ? 'src/infrastructure/cli/reset-identities.ts'
        : 'dist/infrastructure/cli/reset-identities.js',
    ];
    await expect(compose(reset)).rejects.toMatchObject({
      code: 1,
      stderr: expect.stringContaining(
        'Identity reset failed; confirmation and MongoDB are required',
      ),
    });
    expect(
      (
        await compose(['ps', '--status', 'running', '--quiet', 'app'])
      ).stdout.trim(),
    ).not.toBe('');
    await fixture('verify');

    await compose(['stop', 'app']);
    expect((await compose([...reset, '--confirm'])).stdout).toContain(
      'Removed 2 simulator identities.',
    );
    expect(
      (
        await compose(['ps', '--status', 'running', '--quiet', 'app'])
      ).stdout.trim(),
    ).toBe('');
    await compose(['up', '--detach']);
    await expectReady();
    await fixture('verify-reset');
  });
});
