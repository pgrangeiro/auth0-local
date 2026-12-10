# Password grant and JWT verification

The local simulator authenticates synthetic identities and issues RS256 access
tokens. It is not a deployable identity provider. Auth0 describes the password
grant as a flow for highly trusted applications unable to use redirects; this
local simulation is not a recommendation to deploy that flow.

## Configuration

| Variable                   | Meaning                                                              |
| -------------------------- | -------------------------------------------------------------------- |
| `API_AUDIENCE`             | Required nonblank audience; requests must match it exactly           |
| `PASSWORD_CONNECTION`      | Required nonblank, case-sensitive connection used for password login |
| `ACCESS_TOKEN_TTL_SECONDS` | Token lifetime, an integer from 1 to 86,400; defaults to 3,600       |
| `ISSUER`                   | The existing `https://localhost:8443/` issuer                        |

Invalid configuration fails startup. Signup may create identities in other
connections, but password login uses only `PASSWORD_CONNECTION`.

## Token contract

`POST /oauth/token` accepts JSON or `application/x-www-form-urlencoded` with
nonempty string `grant_type`, `client_id`, `audience`, `username`, and
`password`. The supported grant type is `password`. The client ID is required
but is not validated against a registry or authenticated with a secret.
Usernames use the existing normalized-email matching rules; passwords are not
trimmed or normalized. Duplicate JSON keys and repeated form parameters used
for these fields are rejected.

HTTP 200 returns JSON containing a nonempty `access_token`, `token_type` of
`Bearer`, and integer `expires_in`. Token responses use `Cache-Control:
no-store` and `Pragma: no-cache`. Each token has `iss`, `aud`, `sub`, `iat`,
`exp`, and a fresh random `jti`; repeated logins produce distinct tokens.
Passwords, signup metadata, and user profile details are not included.

Failures return no token:

| Status | `error`                  | Meaning                                                                          |
| ------ | ------------------------ | -------------------------------------------------------------------------------- |
| 400    | `invalid_request`        | Missing, malformed, repeated, or invalid fields, including a mismatched audience |
| 400    | `unsupported_grant_type` | Unsupported grant type                                                           |
| 400    | `invalid_scope`          | Nonempty scope; scope authorization is not implemented                           |
| 400    | `invalid_grant`          | Unknown identity or incorrect password                                           |
| 500    | `server_error`           | Operational or signing failure                                                   |

Oversized requests and unsupported content types can receive 413 and 415.
Refresh tokens, ID tokens, realm grants, discovery, MFA, client-secret
authentication, scope authorization, and token revocation are not implemented.

## JWKS and signing keys

`GET /.well-known/jwks.json` publishes a `keys` array with the public RSA
verification key, `kid`, `alg: RS256`, and `use: sig`. Consumers must validate
signature, issuer, audience, subject, and expiry; never disable JWT or TLS
verification.

The simulator generates an RSA key on first startup and stores the private key
in `auth0_local.signing_keys` on the existing MongoDB volume. It is not
encrypted by this simulator. MongoDB has no published host port, but peers on
the Docker network can reach it without authentication. Keep the network and
volume trusted, use synthetic accounts only, and never commit or log keys.

Ordinary restarts preserve the key and `kid`. A corrupt stored key fails
startup; it is not automatically replaced. Identity reset does not delete the
key or revoke existing tokens. Deleting the volume deletes the key; a later
startup creates a new key. Consumers may cache an older JWKS, so deleting the
volume does not guarantee immediate revocation. Key rotation and revocation are
not implemented.

## Verification

The automated tests verify JSON and form login, wrong credentials and invalid
requests, unique tokens, ordinary JWT verification and rejection cases, public
JWKS contents, signing-key persistence, and identity-reset isolation. Both
Compose modes exercise signup, login, JWKS verification, container recreation,
and reset. These checks do not verify a real Auth0 tenant or a consumer's
session exchange and replay behavior.
