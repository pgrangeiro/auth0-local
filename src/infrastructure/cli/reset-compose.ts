import { execFileSync } from 'node:child_process';

type RunCompose = (args: readonly string[]) => void;

const resetComposeIdentities = (
  args: readonly string[],
  run: RunCompose = (command) => {
    execFileSync('docker-compose', [...command], { stdio: 'inherit' });
  },
) => {
  if (
    !args.includes('--confirm') ||
    args.some((arg) => !['--confirm', '--development'].includes(arg)) ||
    new Set(args).size !== args.length
  ) {
    throw new Error('Use identities:reset --confirm [--development]');
  }
  const development = args.includes('--development');
  const files = development
    ? ['-f', 'compose.yaml', '-f', 'compose.dev.yaml']
    : ['-f', 'compose.yaml'];
  const entry = development
    ? [
        'node',
        '--conditions=development',
        'src/infrastructure/cli/reset-identities.ts',
      ]
    : ['node', 'dist/infrastructure/cli/reset-identities.js'];
  run([...files, 'stop', 'app']);
  run([...files, 'run', '--rm', '--no-deps', 'app', ...entry, '--confirm']);
};

if (import.meta.main) {
  try {
    resetComposeIdentities(process.argv.slice(2));
  } catch {
    console.error(
      'Reset failed; use --confirm [--development] and check Compose',
    );
    process.exitCode = 1;
  }
}

export { resetComposeIdentities };
