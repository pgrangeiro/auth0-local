# Local HTTPS and browser access

## Outcome

Serve one trusted HTTPS issuer on a nonstandard port, reachable from the host
API process, local web client, iOS simulator, and Android emulator.

## Required behavior

- Use the same issuer URL across clients and the consumer API, including port
  and trailing slash. Platform-specific routing must not change token issuer
  expectations.
- Preserve certificate verification in every client and outbound connection.
- Allow the configured local browser origin to send signup and token requests,
  including required preflight requests.
- Limit networking and trust changes to the local development setup.
  CORS does not provide network access control.
- Treat unreachable endpoints and untrusted certificates as failures.

## Verification

- Each supported platform and the consumer API reaches and trusts the issuer
  without disabling certificate verification (FR-1; AC-1).
- The configured web origin completes preflight and credential-bearing requests
  over HTTPS (FR-6; AC-8).

## Implemented transport

Fastify terminates HTTPS directly through Node at `https://localhost:8443/`. There is no HTTP
listener or redirect. `GET /health` returns `200 {"status":"ok"}`. Signup
requires a configured registration gate; password grant and JWKS are available.
TLS and CORS support alone do not establish a successful consumer flow.

The app factory is separate from the process entry point. Fastify registers
the health and OPTIONS routes and applies the origin policy before parsing
request bodies. Automatic request logging is disabled; unexpected request
failures emit a fixed diagnostic without request data.

| Variable          | Meaning                                                                                 |
| ----------------- | --------------------------------------------------------------------------------------- |
| `ISSUER`          | Defaults to `https://localhost:8443/`; other values are rejected                        |
| `HOST`            | Defaults to `127.0.0.1`; Compose uses `0.0.0.0` inside its container                    |
| `TLS_CERT_PATH`   | Required leaf certificate file; Compose defaults to host `.certs/cert.pem`              |
| `TLS_KEY_PATH`    | Required leaf private key file; Compose defaults to host `.certs/key.pem`               |
| `TLS_GID`         | Compose supplementary group for reading a group-readable key; export the key's group ID |
| `ALLOWED_ORIGINS` | Comma-separated exact browser origins; empty means no browser origins are allowed       |

Certificate and key files must exist and be readable; invalid TLS material fails
startup rather than falling back to HTTP. Compose mounts only those two files
read-only, runs as a non-root user, and publishes `127.0.0.1:8443:8443`.
The service remains reachable by peers on its Docker network.

`ALLOWED_ORIGINS` accepts HTTP/HTTPS origins such as `http://localhost:8081`,
without trailing slash, path, credentials, query, wildcard, or fragment.
Disallowed origins, including `null`, receive `403`. Requests without Origin
are permitted for native and server-side clients; this is not authentication.
Allowed responses include the exact `Access-Control-Allow-Origin` and
`Vary: Origin`, including `404` responses. Cookies are not enabled.

Allowed-origin OPTIONS requests to `/dbconnections/signup` and `/oauth/token`
return `204` only for requested method POST and no requested headers other than
Content-Type. Header names are matched case-insensitively. Other preflights
receive `403`. Signup and token routes are implemented.

## Certificate setup

Install mkcert using its platform instructions, then explicitly install its
development CA with `mkcert -install`. This modifies local trust stores and is
not performed by the app or Docker.

```sh
mkdir -p .certs
mkcert -cert-file .certs/cert.pem -key-file .certs/key.pem localhost 127.0.0.1 ::1
chmod 640 .certs/key.pem
export TLS_GID="$(id -g)"
```

The key's group must match `TLS_GID`. Keep it group-readable only for a trusted
local group; do not make it world-readable to fix container permissions.
The ignored `.certs` directory is excluded from the Docker build context.
Never commit keys, mount the mkcert CA private key, or distribute
`rootCA-key.pem`. Only `rootCA.pem`, from `mkcert -CAROOT`, is needed for trust.

Use the [README run commands](../README.md) for compiled Compose execution
and [contributor instructions](../CONTRIBUTING.md) for source-watching
execution. The example configuration's TLS paths work on the host as well as
for Compose mounts. For source execution outside Docker, use a reachable host
MongoDB and registration gate; shell values override the optional configuration
file:

```sh
TLS_CERT_PATH="$PWD/.certs/cert.pem" TLS_KEY_PATH="$PWD/.certs/key.pem" \
  ALLOWED_ORIGINS="http://localhost:8081" \
  REGISTRATION_GATE_URL="http://localhost:3000/registration/check" \
  MONGODB_URI="mongodb://127.0.0.1:27017" \
  API_AUDIENCE="https://api.example.test" PASSWORD_CONNECTION="Database" pnpm dev
```

A Node consumer process can explicitly trust the development CA at startup:

```sh
NODE_EXTRA_CA_CERTS="$(mkcert -CAROOT)/rootCA.pem" node your-consumer.js
```

The registration gate in this example must already implement the
[gate contract](03-database-signup.md), and MongoDB must be reachable at the
specified URI. This is a development-only trust
addition, not permission to disable TLS or
JWT validation. Apply it only to local consumer processes.

## Platform verification

Host and both Compose modes can be checked automatically with a supplied CA:

```sh
curl --cacert "$(mkcert -CAROOT)/rootCA.pem" https://localhost:8443/health
curl --cacert "$(mkcert -CAROOT)/rootCA.pem" -i -X OPTIONS \
  -H 'Origin: http://localhost:8081' \
  -H 'Access-Control-Request-Method: POST' \
  -H 'Access-Control-Request-Headers: Content-Type' \
  https://localhost:8443/oauth/token
```

The second command requires that origin in `ALLOWED_ORIGINS`.

- **Web:** restart the browser after CA installation. Open the HTTPS health URL,
  then test a request from the configured web origin. A browser warning is a
  trust failure, not something to bypass.
- **iOS simulator:** install the public CA into the selected simulator, for
  example `xcrun simctl keychain booted add-root-cert
"$(mkcert -CAROOT)/rootCA.pem"`. Verify trust in the simulator and test
  `https://localhost:8443/health` from the client. Where the platform requires
  a profile, enable full trust explicitly. Keep these changes development-only.
- **Android emulator:** select the intended emulator and run
  `adb -s <emulator-serial> reverse tcp:8443 tcp:8443`. Install only the public
  CA certificate and configure the app's debug build to trust user-installed
  roots. Browser trust does not prove native-app trust. Some frameworks require
  a custom development build; verify this in the consuming app, not by
  disabling certificate checks.
- **Cleanup:** remove forwarding with
  `adb -s <emulator-serial> reverse --remove tcp:8443`. Remove the CA from
  simulator trust settings when no longer needed. `mkcert -uninstall` removes
  its host trust installation; do not delete or change another developer's CA.

These emulator steps are manual checks; automated host tests do not establish
their success. No private consumer repositories need to be referenced here.

## Troubleshooting and remaining verification

- Connection refused: confirm the container is running and Android forwarding
  is active; forwarding may need reapplication after emulator restart.
- IPv6 localhost failure: the host publication is IPv4 loopback. Verify
  resolution/fallback or test `curl --ipv4` without changing the issuer or
  bypassing hostname validation.
- Permission denied: verify the key group, `TLS_GID`, and read-only mount paths.
- Certificate error: check expiry, localhost SAN, and CA trust separately on
  each platform. Regenerate the leaf certificate and restart after rotation.
- CORS failure: match the exact origin, including scheme and port; no wildcard
  or cookie support is provided.

Full credential-bearing browser flows (AC-8), and iOS/Android trust and
connectivity, require the manual checks above.
