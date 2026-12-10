# Database signup and registration gate

The local simulator creates a synthetic identity only after a configured
registration gate confirms the request. The gate is a simulator integration,
not an Auth0 endpoint or a general Actions runtime.

## Signup contract

`POST /dbconnections/signup` accepts JSON with nonempty string `client_id`,
`connection`, `email`, and `password`. `user_metadata` is optional and defaults
to `{}`. When supplied it must be a JSON object; nested JSON values and
arbitrary property names are accepted subject to the server's request-size
limit. Client IDs and connections are not checked against a registry, and no
email-format or password-strength policy is implemented. Passwords are not
trimmed. Email matching uses the rules in [test identities](02-test-identities.md).

Success returns HTTP 200 with `{ "_id": "auth0|...", "email": "..." }`.
The original email and metadata are stored with the identity; passwords are
stored as salted hashes. Metadata is stored as JSON and is not included in the
signup response or logs. **All metadata, including one-time grants, remains in
MongoDB until identity reset.** Do not use real credentials or sensitive data.
Auth0 describes user metadata as editable and not a secure data store.

This metadata contract deliberately differs from the
[Auth0 signup reference](https://auth0.com/docs/api/authentication/signup/create-a-new-user):
Auth0 specifies up to ten properties, names of up to 100 characters, and string
values of up to 500 characters.

## Gate contract and setup

Set `REGISTRATION_GATE_URL` to the complete endpoint URL reachable from the
simulator process. The gate receives exactly:

```json
{
  "signupEmail": "user@example.test",
  "user_metadata": {}
}
```

Only HTTP 204 confirms signup. A gate expecting a different request schema
needs a separate consumer-owned adapter. Do not configure a real Auth0 endpoint.
URLs may use HTTP or HTTPS; only use trusted local gates and synthetic data.
The signup password and client ID are not forwarded to the gate. Metadata can
contain sensitive data and HTTP exposes it to network peers; prefer HTTPS with a
trusted certificate. TLS certificate and hostname verification are never disabled.

The gate is contacted once with a five-second timeout; redirects and retries
are disabled. A timeout or connection failure can leave the gate's outcome
unknown. A confirmed gate check happens before identity creation: a duplicate or
storage failure may occur after a gate has consumed a grant. No rollback or
automatic recovery is provided.

For a host service accessed from Docker Desktop, a URL may use
`http://host.docker.internal:<port>/<path>`. The host service and the gate
endpoint must already exist; container `localhost` refers to the container
itself. On other Docker hosts, configure a network-reachable local address.

For a locally issued HTTPS gate certificate, provide its public CA using
`NODE_EXTRA_CA_CERTS` for source execution. For Compose, set `GATE_CA_PATH` to
the public CA file and add `-f compose.gate-tls.yaml` to the selected Compose
command. The override mounts only the public CA read-only. Do not mount or
distribute a CA private key.

## Failures

The Auth0 endpoint documents 400 for invalid parameters and 409 for an existing
user. The following JSON error objects are simulator-defined, not a claim of
exact Auth0 error-body compatibility:

| Status | `error`                   | Meaning                                    |
| ------ | ------------------------- | ------------------------------------------ |
| 400    | `invalid_request`         | Invalid signup input or malformed JSON     |
| 403    | `access_denied`           | Gate rejected the request                  |
| 409    | `user_exists`             | Duplicate identity after gate confirmation |
| 502    | `temporarily_unavailable` | Gate unavailable or did not confirm        |
| 504    | `temporarily_unavailable` | Gate request timed out                     |
| 500    | `server_error`            | Identity creation or other server failure  |

Gate 4xx responses other than 408 and 429 are rejections; redirects, 408, 429,
5xx, and other non-204 statuses are unconfirmed. Oversized or unsupported
content can receive 413 or 415. These failures never create an identity.
