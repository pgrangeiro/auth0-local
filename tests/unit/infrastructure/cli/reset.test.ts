import { resetComposeIdentities } from '#infrastructure/cli/reset-compose';
import { resetIdentities } from '#infrastructure/cli/reset-identities';
import { getDatabaseUri } from '#infrastructure/config/mongodb.config';
import { describe, expect, it, vi } from 'vitest';

describe('confirmed identity reset', () => {
  it.each([
    { args: [] },
    { args: ['--development'] },
    { args: ['--confirm', '--unknown'] },
    { args: ['--confirm', '--confirm'] },
  ])('rejects arguments %j before invoking Compose', ({ args }) => {
    const run = vi.fn();
    expect(() => resetComposeIdentities(args, run)).toThrow();
    expect(run).not.toHaveBeenCalled();
  });

  it.each([false, true])(
    'stops before reset and leaves app stopped (development=%s)',
    (development) => {
      const run = vi.fn();
      resetComposeIdentities(
        development ? ['--confirm', '--development'] : ['--confirm'],
        run,
      );
      const files = development
        ? ['-f', 'compose.yaml', '-f', 'compose.dev.yaml']
        : ['-f', 'compose.yaml'];
      expect(run.mock.calls).toEqual([
        [[...files, 'stop', 'app']],
        [
          [
            ...files,
            'run',
            '--rm',
            '--no-deps',
            'app',
            'node',
            ...(development
              ? [
                  '--conditions=development',
                  'src/infrastructure/cli/reset-identities.ts',
                ]
              : ['dist/infrastructure/cli/reset-identities.js']),
            '--confirm',
          ],
        ],
      ]);
    },
  );

  it('propagates stop and reset failures without proceeding or restarting', () => {
    const stopFailure = vi.fn(() => {
      throw new Error('stop failed');
    });
    expect(() => resetComposeIdentities(['--confirm'], stopFailure)).toThrow(
      'stop failed',
    );
    expect(stopFailure).toHaveBeenCalledTimes(1);
    const resetFailure = vi
      .fn()
      .mockImplementationOnce(() => undefined)
      .mockImplementationOnce(() => {
        throw new Error('reset failed');
      });
    expect(() => resetComposeIdentities(['--confirm'], resetFailure)).toThrow(
      'reset failed',
    );
    expect(resetFailure).toHaveBeenCalledTimes(2);
  });

  it('requires confirmation at the database-only entry point', async () => {
    await expect(resetIdentities([], {})).rejects.toThrow('--confirm');
    await expect(resetIdentities(['--confirm'], {})).rejects.toThrow(
      'MONGODB_URI',
    );
  });

  it.each([undefined, '', 'https://localhost:27017', 'mongodb://'])(
    'rejects invalid database configuration without including it in diagnostics',
    (uri) => {
      expect(() =>
        getDatabaseUri(uri === undefined ? {} : { MONGODB_URI: uri }),
      ).toThrow('MONGODB_URI must be a MongoDB connection URI');
    },
  );
});
