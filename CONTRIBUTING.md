# Contributing

Follow the [README](README.md) to clone and configure the simulator. It is
for local development only: use synthetic accounts, never expose it to real
users, and do not commit secrets, private keys, or credentials.

## Development setup

Install Node.js 26 and pnpm 12.23.0, then install dependencies:

```sh
pnpm install --frozen-lockfile
```

For source-watching execution in Compose, use this instead of the README's
compiled service command:

```sh
docker-compose -f compose.yaml -f compose.dev.yaml up --build
```

Both Compose modes use port 8443; run only one at a time. For direct host
execution, MongoDB and the registration gate must be reachable from the host.
See [HTTPS setup](docs/01-local-https.md) for the `pnpm dev` command and
configuration. Direct Node execution uses dotenv; `DOTENV_CONFIG_PATH` can
select an alternative configuration file. Compose uses `--env-file` instead.
The default configuration file is optional; missing required settings still
fail startup. Compose supplies its own container host, issuer, MongoDB URI,
and TLS paths; the configured TLS paths select the host files to mount.

The simulator stores its unencrypted private signing key in the local MongoDB
volume. See [identity reset](docs/02-test-identities.md#explicit-reset) and
[signing-key lifecycle](docs/04-password-grant.md#jwks-and-signing-keys)
before resetting identities or deleting the volume.

## Checks

Run the existing checks before opening a pull request:

```sh
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test
pnpm build
pnpm secret-scan
```

The secret scan requires Gitleaks 8.30.1 and checks staged changes. The normal
test suite is Docker-free; MongoDB integration tests download an isolated
MongoDB 8.0.38 binary on first use.

Run the isolated Compose tests in both modes:

```sh
pnpm test:compose
COMPOSE_MODE=development pnpm test:compose
```

They require Docker, Compose, OpenSSL, and a free port 8443. They create
temporary certificates and a unique Compose project and clean up their own
containers and volume. The tests use standalone `docker-compose` on macOS and
`docker compose` on Linux.

CI runs the checks and both Compose modes, and scans the full Git history for
secrets. Include focused tests for behavior changes and describe the changes
and checks in the pull request. See [Architecture](docs/architecture.md) for
code organization, dependency boundaries, and testing guidance.
