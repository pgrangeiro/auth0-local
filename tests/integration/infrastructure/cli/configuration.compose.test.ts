import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';

const execute = promisify(execFile);

describe('Compose configuration example', () => {
  it('uses example values, respects shell precedence, and retains container settings', async () => {
    const [executable, ...prefix] =
      process.platform === 'darwin'
        ? ['docker-compose']
        : ['docker', 'compose'];
    if (!executable) throw new Error('Compose command is missing');
    const files = ['-f', 'compose.yaml'];
    if (process.env.COMPOSE_MODE === 'development')
      files.push('-f', 'compose.dev.yaml');
    const { stdout } = await execute(
      executable,
      [
        ...prefix,
        '--env-file',
        '.env.example',
        ...files,
        'config',
        '--format',
        'json',
      ],
      {
        env: {
          PATH: process.env.PATH,
          API_AUDIENCE: 'https://shell.example.test',
        },
      },
    );
    const config = JSON.parse(stdout) as {
      services: { app: { environment: Record<string, string> } };
    };
    expect(config.services.app.environment).toMatchObject({
      API_AUDIENCE: 'https://shell.example.test',
      PASSWORD_CONNECTION: 'Database',
      REGISTRATION_GATE_URL:
        'http://host.docker.internal:3000/registration/check',
      HOST: '0.0.0.0',
      MONGODB_URI: 'mongodb://mongodb:27017',
      TLS_CERT_PATH: '/run/tls/cert.pem',
      TLS_KEY_PATH: '/run/tls/key.pem',
    });
  });
});
