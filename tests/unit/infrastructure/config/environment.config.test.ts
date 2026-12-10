import { loadEnvironment } from '#infrastructure/config/environment.config';
import { getTokenConfig } from '#infrastructure/config/token.config';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';

describe('environment configuration', () => {
  const directory = mkdtempSync(join(tmpdir(), 'auth0-config-'));
  const path = join(directory, 'configuration.txt');

  it('loads settings without overriding shell values', () => {
    writeFileSync(
      path,
      'API_AUDIENCE=https://file.example.test\nPASSWORD_CONNECTION=File\n',
    );
    const environment: NodeJS.ProcessEnv = {
      DOTENV_CONFIG_PATH: path,
      API_AUDIENCE: 'https://shell.example.test',
    };

    loadEnvironment(environment);

    expect(getTokenConfig(environment)).toEqual({
      audience: 'https://shell.example.test',
      connection: 'File',
      lifetimeSeconds: 3600,
    });
  });

  it('leaves required-setting validation in place when the default file is absent', () => {
    const configModule = pathToFileURL(
      resolve('src/infrastructure/config/environment.config.ts'),
    ).href;
    const output = execFileSync(
      process.execPath,
      [
        '--conditions=development',
        '--input-type=module',
        '-e',
        `import { loadEnvironment } from ${JSON.stringify(configModule)}; loadEnvironment({}); console.log('loaded');`,
      ],
      { cwd: directory, env: {}, encoding: 'utf8' },
    );
    expect(output.trim()).toBe('loaded');
    expect(() => getTokenConfig({})).toThrow('API_AUDIENCE');
  });

  it.each(['missing', 'directory'])(
    'reports an explicitly selected %s file',
    (name) => {
      const selected =
        name === 'directory' ? directory : join(directory, 'missing.txt');
      expect(() => loadEnvironment({ DOTENV_CONFIG_PATH: selected })).toThrow(
        'Unable to load environment configuration file',
      );
    },
  );

  it('rejects an empty explicit path without falling back', () => {
    expect(() => loadEnvironment({ DOTENV_CONFIG_PATH: '' })).toThrow(
      'Unable to load environment configuration file',
    );
  });

  it('does not log configuration details even when dotenv debugging is enabled', () => {
    writeFileSync(
      path,
      'DOTENV_CONFIG_DEBUG=true\nPASSWORD_CONNECTION=synthetic\n',
    );
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      loadEnvironment({
        DOTENV_CONFIG_PATH: path,
        DOTENV_CONFIG_DEBUG: 'true',
      });
      expect(log).not.toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });

  afterEach(() => {
    rmSync(path, { force: true });
  });
  afterAll(() => {
    rmSync(directory, { recursive: true, force: true });
  });
});
