# Password grant and JWT verification

## Outcome

Authenticate stored test identities and issue access tokens that a consumer API
can verify using ordinary JWT validation.

## Contracts

- `POST /oauth/token` accepts JSON fields `grant_type`, `client_id`, `audience`,
  `username`, and `password` for the password grant.
- Success returns HTTP `200` with a nonempty `access_token`, `token_type` equal
  to `Bearer`, and a positive integer `expires_in`.
- Incorrect credentials return a 4xx JSON response containing
  `error: "invalid_grant"` and no access token.
- `GET /.well-known/jwks.json` publishes the public verification keys.
- Sign access tokens with RS256. Include a nonempty `sub`, expiry, the exact
  configured issuer including port and trailing slash, and the configured API
  audience.
- Every successful authentication issues a distinct token, even for the same
  identity, so consumers with single-use token exchange can distinguish logins.

## Boundaries and failures

Consumer APIs remain responsible for validating signature, issuer, audience,
subject, and expiry. The simulator must not require a validation bypass.
Unavailable JWKS or invalid tokens must not produce successful authentication.
Consumer-issued sessions and token-exchange replay handling are outside the
simulator.

## Verification

- Stored credentials authenticate; incorrect credentials return the documented
  failure (FR-4; AC-6).
- A consumer validates an issued token against JWKS and rejects wrong issuer,
  audience, signature, and expiry (FR-5; AC-7).
- Two authentications yield distinct tokens. A consumer implementing single-use
  exchange can exchange each once (FR-5; AC-7).

## Open decisions

- Token lifetime and token uniqueness mechanism. Identity subjects use the
  stable `auth0|<UUID>` format from [test identities](02-test-identities.md).
- Signing-key generation, storage, rotation, and restart behavior.
- Exact validation of client ID, audience, unsupported grant types, and
  malformed requests.
- Refresh tokens, ID tokens, and discovery are not specified by this feature.
