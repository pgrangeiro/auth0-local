# auth0-local

A local Auth0 simulator for development without contacting Auth0.
**Use synthetic accounts only. Do not expose it to real users.**

## Requirements

- Git, curl, Docker, and standalone Docker Compose (`docker-compose`).
- mkcert for local HTTPS certificates.
- A trusted local registration gate implementing the
  [gate contract](docs/03-database-signup.md).

## Clone and configure

```sh
git clone https://github.com/pgrangeiro/auth0-local.git
cd auth0-local
cp -n .env.example .env
```

Edit the copied configuration for your local client and registration gate.
The example's `host.docker.internal` address requires Docker support; on Linux,
use a host address reachable from the container if needed. HTTP exposes signup
metadata to network peers, so prefer verified HTTPS for the gate.
The configured audience and connection must match the client.
Shell variables take precedence over the configuration file.

Generate a certificate and set its group for the container:

```sh
mkdir -p .certs
mkcert -install
mkcert -cert-file .certs/cert.pem -key-file .certs/key.pem localhost 127.0.0.1 ::1
chmod 640 .certs/key.pem
export TLS_GID="$(id -g)"
```

`mkcert -install` changes local certificate trust. See
[HTTPS setup](docs/01-local-https.md) for trust and platform instructions.

## Run

```sh
docker-compose up --build
```

Check readiness with the local CA:

```sh
curl --cacert "$(mkcert -CAROOT)/rootCA.pem" https://localhost:8443/health
```

The response is `{"status":"ok"}`. Stop with `Ctrl+C`. Compose persists
identities and signing keys in a local volume; see
[identity reset](docs/02-test-identities.md#explicit-reset) for cleanup.

See the [integration guide](docs/06-integration-guide.md) to connect a client
and consumer API, [feature documentation](docs/README.md) for behavior, or
[CONTRIBUTING.md](CONTRIBUTING.md) to work on the project.
