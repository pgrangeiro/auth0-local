# auth0-local

**Local development only; not a deployable identity provider.**
Use synthetic test accounts only. Do not expose this simulator to real users.

A local Auth0 simulator for developing without contacting Auth0.

## Status

The Fastify service exposes HTTPS readiness and browser CORS handling. Internal
identity storage, registration-gated signup, password-grant tokens, and JWKS
are implemented with Mongoose/MongoDB.

The intended first version supports local web, iOS simulator, and Android
emulator development. It is not a complete Auth0 replacement and does not
verify real Auth0 tenant configuration.

Planned capabilities are described in the [feature documentation](docs/README.md).
See [Architecture](docs/architecture.md) for organization and dependency boundaries.

## Requirements

- Docker and Docker Compose. The commands below use the standalone
  `docker-compose` command.
- For running checks or the reset CLI outside Docker: Node.js 26 and pnpm 12.23.0.
- For the local secret scan: Gitleaks 8.30.1.
- For local certificate setup: mkcert. TLS integration tests use OpenSSL.

The app container uses Node.js 26.15.0 on Alpine. Compose runs MongoDB 8.0.38
without a published database port. MongoDB integration tests download an
isolated matching binary on first use; they do not require Compose.

## Run

Generate local certificates after installing mkcert:

```sh
mkdir -p .certs
mkcert -install
mkcert -cert-file .certs/cert.pem -key-file .certs/key.pem localhost 127.0.0.1 ::1
chmod 640 .certs/key.pem
export TLS_GID="$(id -g)"
export ALLOWED_ORIGINS="http://localhost:8081"
export REGISTRATION_GATE_URL="http://host.docker.internal:3000/registration/check"
export API_AUDIENCE="https://api.example.test"
export PASSWORD_CONNECTION="Database"
```

`mkcert -install` changes local certificate trust; perform it explicitly on your
own development machine. See [HTTPS setup](docs/01-local-https.md) for trust,
configuration, and emulator instructions.
The registration gate must be a trusted local service implementing the
[gate contract](docs/03-database-signup.md); this example does not start one.
HTTP exposes signup metadata to network peers; prefer verified HTTPS.
The configured audience and connection must match the local client. Optionally
set `ACCESS_TOKEN_TTL_SECONDS` (default 3600). See
[password grant](docs/04-password-grant.md) for token and signing-key behavior.

Run the compiled local service:

```sh
docker-compose up --build
```

For source-watching local execution, run instead:

```sh
docker-compose -f compose.yaml -f compose.dev.yaml up --build
```

Both use the same host port; run only one at a time. Stop with `Ctrl+C`.
The readiness endpoint is `https://localhost:8443/health` and returns
`{"status":"ok"}`. It is published only on host loopback, but is reachable from
the Docker network. Signup, password grant, and JWKS endpoints are available.

```sh
curl --cacert "$(mkcert -CAROOT)/rootCA.pem" https://localhost:8443/health
```

### Identity persistence and reset

Compose stores synthetic identities in its `identities` named volume. Ordinary
stops and container recreation preserve it; `down --volumes` deletes it.
The app requires `MONGODB_URI` (set to `mongodb://mongodb:27017` in Compose).
The simulator uses the `auth0_local` database's `identities` and `signing_keys`
collections. The private signing key is stored unencrypted in the local volume.

After installing dependencies and building the selected app image:

```sh
pnpm identities:reset --confirm
# For source-watching execution:
pnpm identities:reset --confirm --development
```

Reset stops the selected Compose app, removes only simulator identities, and
leaves the app stopped. MongoDB must be running. Restart with the corresponding
`docker-compose up` command. Do not start other writers against that database
during reset; independently running processes are not coordinated.
Missing confirmation makes no changes.

See [test identities](docs/02-test-identities.md) for matching rules and reset
boundaries. Reset does not clear consumer data or revoke existing tokens/sessions.

## Checks

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test
pnpm build
pnpm secret-scan
```

The local secret scan checks staged changes. GitHub Actions runs the checks,
scans the full Git history with Gitleaks, and verifies both Compose workflows
on pushes and pull requests.

Run the isolated Docker lifecycle test separately (requires Docker, Compose,
OpenSSL, and a free port 8443):

```sh
pnpm test:compose
COMPOSE_MODE=development pnpm test:compose
```

It creates temporary certificates and a unique Compose project, then removes
its containers and identity volume. The normal `pnpm test` suite stays Docker-free.
The Docker test uses standalone `docker-compose` on macOS and `docker compose`
on Linux.

## License

[MIT](LICENSE)
