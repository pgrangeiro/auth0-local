# auth0-local

**Local development only; not a deployable identity provider.**
Use synthetic test accounts only. Do not expose this simulator to real users.

A local Auth0 simulator for developing without contacting Auth0.

## Status

The simulator has not been implemented. The current Fastify service only exposes
an HTTPS readiness endpoint and browser CORS handling; it does not accept
credentials or simulate Auth0.

The intended first version supports local web, iOS simulator, and Android
emulator development. It is not a complete Auth0 replacement and does not
verify real Auth0 tenant configuration.

Planned capabilities are described in the [feature documentation](docs/README.md).

## Requirements

- Docker and Docker Compose. The commands below use the standalone
  `docker-compose` command.
- For running checks outside Docker: Node.js 26 and pnpm 12.23.0.
- For the local secret scan: Gitleaks 8.30.1.
- For local certificate setup: mkcert. TLS integration tests use OpenSSL.

The container uses Node.js 26.15.0 on Alpine.

## Run

Generate local certificates after installing mkcert:

```sh
mkdir -p .certs
mkcert -install
mkcert -cert-file .certs/cert.pem -key-file .certs/key.pem localhost 127.0.0.1 ::1
chmod 640 .certs/key.pem
export TLS_GID="$(id -g)"
export ALLOWED_ORIGINS="http://localhost:8081"
```

`mkcert -install` changes local certificate trust; perform it explicitly on your
own development machine. See [HTTPS setup](docs/01-local-https.md) for trust,
configuration, and emulator instructions.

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
the Docker network. Authentication routes still return `404`.

```sh
curl --cacert "$(mkcert -CAROOT)/rootCA.pem" https://localhost:8443/health
```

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

## License

[MIT](LICENSE)
