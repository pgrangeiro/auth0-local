# Development isolation and safe failures

This simulator is for local development only, not a deployable identity
provider. Use synthetic accounts and trusted local resources. Never commit
credentials, private keys, or tokens.

## Network and trust boundaries

Compose publishes HTTPS only on host loopback and does not publish MongoDB's
port. The app binds to the container network, and Docker-network peers can
reach both it and unauthenticated MongoDB. Host execution can bind to
`0.0.0.0`. MongoDB and registration-gate URLs are configurable and are not
restricted to local addresses. Loopback publication is not complete network
isolation; keep the host, Docker network, configured services, and volume
trusted.

The simulator requires HTTPS for inbound requests. Gate HTTPS certificate
verification remains enabled, though HTTP gates are permitted and expose
metadata to network peers. The consumer must validate JWT signatures, issuer,
audience and expiry, trust the development CA, and configure its own exact
origins without bypassing TLS or token verification. See
[HTTPS setup](01-local-https.md) and [password grant](04-password-grant.md).

## Data and logs

Passwords are stored as salted scrypt hashes. Signup metadata is forwarded to
the configured registration gate and persisted with the identity; any
grant in that metadata is therefore also stored and forwarded. Use synthetic
data only. The MongoDB volume stores the signing key unencrypted. Identity
reset does not delete this key or revoke issued tokens and sessions; see
[identity reset](02-test-identities.md#explicit-reset).

Fastify request logging is disabled. Signup and token-issuance flow logs
contain only the fixed flow name, state, and elapsed duration. Expected
credential mismatches and signup denials are recorded as rejected; operational
failures as failed. Logs do not include request bodies, passwords, tokens,
metadata, grants, identity attributes, or raw exception details. Failed log
writes produce a fixed fallback diagnostic without changing the authentication
result; if the fallback itself fails, the operation still retains its result.

The application and its Compose container logs are tested with synthetic
success and failure flows. External proxies, registration gates, consumers,
and their log collection are separately controlled: configure them not to log
authentication payloads, tokens, or grants.

## Failures and verification

Malformed input and rejected credentials do not authenticate; denied or
unavailable gates do not create an identity. Storage and signing failures
remain failures, not successful responses. Refer to the
[signup](03-database-signup.md) and [token](04-password-grant.md) contracts for
specific responses.

Automated tests cover password hashes, TLS and JWT verification failures, exact
origin handling, safe authentication logging, and both Compose execution
modes. These tests do not validate real Auth0 configuration, consumer origin
rules, external logs, or the security of independently managed networks.
