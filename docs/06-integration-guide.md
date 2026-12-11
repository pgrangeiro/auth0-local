# Local integration guide

Use the simulator with synthetic accounts and trusted local services only. It
is not a deployable identity provider or a replacement for testing a real
Auth0 tenant.

The client sends signup and password-grant requests to the simulator. A
consumer-owned registration gate confirms signup, and the consumer API verifies
the resulting access token. Grant issuance, session exchange and business
provisioning belong to the consumer, not the simulator.

## Prerequisites and configuration

Install Git, curl, Docker, standalone `docker-compose`, mkcert, Node.js 26 and
pnpm 12.23.0. Node and pnpm are needed for the verification example and
identity reset. Follow the [README](../README.md) to clone, configure, install
the local development CA, create a localhost certificate and start Compose.
From the repository root, also install the project's dependencies:

```sh
pnpm install --frozen-lockfile
```

Provide a trusted local consumer gate before starting the simulator. Configure
the following values in the copied configuration file or as shell variables:

| Variable                   | Example                                               | Purpose                                                      |
| -------------------------- | ----------------------------------------------------- | ------------------------------------------------------------ |
| `ISSUER`                   | `https://localhost:8443/`                             | Fixed issuer, including port and trailing slash              |
| `API_AUDIENCE`             | `https://api.example.test`                            | Exact token audience expected by the consumer API            |
| `PASSWORD_CONNECTION`      | `Database`                                            | Case-sensitive connection used for signup and password login |
| `ALLOWED_ORIGINS`          | `http://localhost:8081`                               | Exact browser origin; comma-separate multiple origins        |
| `REGISTRATION_GATE_URL`    | `http://host.docker.internal:3000/registration/check` | Gate endpoint reachable **from the simulator container**     |
| `ACCESS_TOKEN_TTL_SECONDS` | `3600`                                                | Token lifetime in seconds                                    |

These are synthetic examples; use your consumer's actual local gate endpoint
and its synthetic grant. Docker Desktop resolves `host.docker.internal` to the
host; on other Docker hosts use a local address reachable from the container.
Container `localhost` refers to that container, not the host. Compose sets its
own issuer, container host, MongoDB URI and TLS paths; the configured TLS paths
select host files to mount. See [HTTPS setup](01-local-https.md) for all
transport settings and [password grant](04-password-grant.md) for token settings.

HTTP exposes gate metadata to network peers. For a gate using a locally issued
HTTPS certificate, configure its certificate for the gate hostname, export
`GATE_CA_PATH` as the path to its **public** CA, and start with:

```sh
docker-compose -f compose.yaml -f compose.gate-tls.yaml up --build
```

The override mounts the public CA into the simulator; never mount or distribute
the CA private key. Use the same Compose files for subsequent `up` commands.
The [signup guide](03-database-signup.md#gate-contract-and-setup) describes
source execution and the full gate contract.

Confirm the simulator is ready:

```sh
curl --cacert "$(mkcert -CAROOT)/rootCA.pem" https://localhost:8443/health
```

Expect `{"status":"ok"}`. The consumer API must also trust that public CA when
retrieving JWKS. For a Node consumer started on the host:

```sh
NODE_EXTRA_CA_CERTS="$(mkcert -CAROOT)/rootCA.pem" node your-consumer.js
```

Configure trust separately for each process or platform. Never disable TLS
certificate or hostname verification. A consumer running in another container
cannot use its own `localhost` to reach the simulator. It needs
consumer-specific forwarding to the host-published port that preserves the
`localhost` TLS hostname and fixed issuer; that routing is not verified here.

## Signup and token flow

1. Use the consumer's own local process to issue a synthetic registration
   grant. Its request, response and grant format are consumer-specific.
2. Adapt the `user_metadata` below to the gate's expected format, including
   the grant if the consumer requires it. This example field is illustrative;
   the simulator does not issue or interpret the grant.
3. Submit the signup request:

```sh
SIGNUP_RESPONSE=$(curl --fail-with-body --silent --show-error \
  --cacert "$(mkcert -CAROOT)/rootCA.pem" \
  -H 'Content-Type: application/json' \
  --data-binary @- https://localhost:8443/dbconnections/signup <<'JSON'
{
  "client_id": "synthetic-client",
  "connection": "Database",
  "email": "user@example.test",
  "password": "synthetic-password",
  "user_metadata": {
    "signupGrant": "replace-with-consumer-issued-synthetic-grant"
  }
}
JSON
)
printf '%s\n' "$SIGNUP_RESPONSE"
```

A successful response is HTTP 200 with `_id` in the form `auth0|<UUID>` and
the supplied `email`. Save the subject for the verification below. Client IDs
are required but are not validated against a registry or authenticated with a
secret. Use the same connection as `PASSWORD_CONNECTION`.

The simulator sends the gate only `signupEmail` and `user_metadata`; it does
not send the password or client ID. Only HTTP 204 confirms signup. Metadata
and any grant in it are forwarded to the gate **and stored with the identity**.
Never use real credentials or sensitive grants. A gate can consume a grant
before a later duplicate-identity or storage failure; no rollback is provided.
Rejections and unavailable gates do not create an identity. See the
[signup contract and errors](03-database-signup.md).

4. Request an access token using the same synthetic identity and configured
   audience:

```sh
TOKEN_RESPONSE=$(curl --fail-with-body --silent --show-error \
  --cacert "$(mkcert -CAROOT)/rootCA.pem" \
  -H 'Content-Type: application/json' \
  --data-binary @- https://localhost:8443/oauth/token <<'JSON'
{
  "grant_type": "password",
  "client_id": "synthetic-client",
  "audience": "https://api.example.test",
  "username": "user@example.test",
  "password": "synthetic-password"
}
JSON
)
```

HTTP 200 returns an `access_token`, `token_type` of `Bearer` and `expires_in`.
The token remains in the shell variable for the next step; do not print it or
send it to logs. Stop if either curl command fails. Incorrect credentials
return HTTP 400 with `invalid_grant`; mismatched audience and malformed
requests also fail. See the [token contract](04-password-grant.md#token-contract)
for the complete response and error behavior.

5. The consumer API must retrieve the public keys from
   `https://localhost:8443/.well-known/jwks.json` over trusted HTTPS and verify
   the RS256 signature, exact issuer and audience, subject and expiration.
   The following host-side check uses this repository's installed `jose`
   dependency; it prints only the verified synthetic subject:

```sh
printf '%s' "$TOKEN_RESPONSE" | \
  NODE_EXTRA_CA_CERTS="$(mkcert -CAROOT)/rootCA.pem" node --input-type=module -e '
import { createRemoteJWKSet, jwtVerify } from "jose";
let input = "";
for await (const chunk of process.stdin) input += chunk;
const { access_token } = JSON.parse(input);
const keys = createRemoteJWKSet(new URL("https://localhost:8443/.well-known/jwks.json"));
const { payload } = await jwtVerify(access_token, keys, {
  algorithms: ["RS256"],
  issuer: "https://localhost:8443/",
  audience: "https://api.example.test",
  requiredClaims: ["iss", "aud", "sub", "exp"]
});
if (typeof payload.sub !== "string" || !payload.sub) throw new Error("Missing subject");
console.log("Verified subject:", payload.sub);
'
```

The verified subject must equal the signup `_id`. Configure the consumer API
with the same issuer and audience and verify the token there as well. If the
consumer supports session exchange or provisioning, follow its own contract
and verify those steps independently. The simulator does not expose those
consumer endpoints. Do not log request bodies, passwords, grants or tokens in
the client, gate, consumer or any proxy.

## Platform routing and trust

Use `https://localhost:8443/` as the issuer on every platform; routing changes
must not change the JWT issuer expectation. The Compose port is published on
host IPv4 loopback. A platform must reach that port and trust the local public
CA without bypassing certificate verification.

- **Host API:** verify `/health` and JWKS with the CA, and configure the
  consumer's HTTP client to trust it. If IPv6 localhost fails, test with
  `curl --ipv4` while keeping the HTTPS hostname unchanged.
- **Web:** install the development CA, restart the browser, and open the
  health URL. Set `ALLOWED_ORIGINS` to the client's exact scheme, host and
  port. Run the preflight command in
  [HTTPS setup](01-local-https.md#platform-verification), then test signup and
  login from that origin. CORS is not network access control.
- **iOS simulator:** install the public CA into the selected simulator, for
  example with `xcrun simctl keychain booted add-root-cert
"$(mkcert -CAROOT)/rootCA.pem"`. Enable full trust if the platform requires
  it, then check the health URL and credential-bearing requests in the client.
- **Android emulator:** run `adb -s <emulator-serial> reverse tcp:8443
tcp:8443`, install the public CA, and configure the consuming app's debug
  build to trust user-installed roots. Verify requests in that app; browser
  trust alone does not establish app trust. Remove the forwarding with
  `adb -s <emulator-serial> reverse --remove tcp:8443` when finished.

The iOS and Android checks are manual and depend on the consuming app and
platform tooling. See [HTTPS setup](01-local-https.md#platform-verification)
for cleanup and troubleshooting; remove development trust when no longer
needed.

## Persistence and reset

Compose retains identities and the signing key in its named volume. To verify
an ordinary restart, stop and restart the same Compose project without removing
its volume:

```sh
docker-compose stop
docker-compose up -d
```

If using the gate TLS override, include the same `-f` options on both commands.
Repeat the password-grant request and JWT verification above: the original
identity must still sign in with the same subject.

To explicitly remove simulator identities, with MongoDB running and no other
database writers active:

```sh
pnpm identities:reset --confirm
docker-compose up -d
```

The reset stops the selected Compose app and leaves it stopped; the second
command starts it again. With the gate TLS override, include its `-f` options
on the `up` command. Repeat the token request: the removed identity must now
receive HTTP 400. Only after curl reports that failure, inspect the captured
error body to confirm `invalid_grant`:

```sh
printf '%s\n' "$TOKEN_RESPONSE"
```

Do not print the response if login succeeds; it contains an access token.

Reset removes identities only. It does not remove consumer data, gate state,
the signing key or existing tokens and sessions, and does not guarantee
revocation. See [identity reset](02-test-identities.md#explicit-reset) and
[signing-key lifecycle](04-password-grant.md#jwks-and-signing-keys).

## Scope of verification

The simulator implements gated database signup, password-grant access tokens
and public JWKS; its existing automated Compose tests exercise those contracts,
identity persistence and reset with a synthetic test gate. They do not verify a
consumer's grant issuance, session exchange or provisioning, or establish that
the manual mobile checks succeed.

Discovery, refresh and ID tokens, MFA, client-secret authentication and
token revocation are not implemented. A successful local flow does not verify
real Auth0 tenant settings or real-provider Actions. Validate those separately
against the real provider.
