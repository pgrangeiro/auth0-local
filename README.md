# auth0-local

A local Auth0 simulator for developing without contacting Auth0.

## Status

The simulator has not been implemented. The current service only exposes a
readiness endpoint; it does not accept credentials or simulate Auth0.

The intended first version supports local web, iOS simulator, and Android
emulator development. It is not a complete Auth0 replacement and does not
verify real Auth0 tenant configuration.

Planned capabilities are described in the [feature documentation](docs/README.md).

## Requirements

- Docker and Docker Compose. The commands below use the standalone
  `docker-compose` command.
- For running checks outside Docker: Node.js 26 and pnpm 12.23.0.
- For the local secret scan: Gitleaks 8.30.1.

The container uses Node.js 26.15.0 on Alpine.

## Run

Run the compiled service:

```sh
docker-compose up --build
```

For development, run the source-watching service instead:

```sh
docker-compose -f compose.yaml -f compose.dev.yaml up --build
```

Both use the same host port; run only one at a time. Stop with `Ctrl+C`.
The readiness endpoint is `http://127.0.0.1:3100/health` and returns
`{"status":"ok"}`. This temporary HTTP endpoint is published only on host
loopback, but is reachable from the Docker network. Do not send it credentials.
HTTPS remains required for the future simulator.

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
