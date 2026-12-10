# Persistent test identities

## Outcome

Retain synthetic identities across service restarts and provide an explicit
local operation to remove them.

## Required behavior

- Preserve the identity's subject and working credentials across restart.
- Store passwords as hashes, never plaintext.
- Remove simulator identities when the explicit reset operation succeeds.
- Do not reset consumer API data, sessions, or registration-gate state.
- Do not promise that identity reset revokes already issued JWTs or consumer
  sessions.

## Storage and matching

Domain ports, use cases, persistence adapters, and composition
responsibilities are described in [Architecture](architecture.md). That
organization does not change the storage and reset contracts below.

- Mongoose manages an explicit identity schema and isolated connections to
  MongoDB 8.0.38. Identities remain in `auth0_local.identities`, persisted through
  a Compose named volume. The database has no published host port, but Docker
  network peers can reach it. Use synthetic data only.
- The model preserves the existing record shape without adding a version field.
  Database indexes are created explicitly before listening, and operation
  buffering is disabled so disconnected storage fails instead of queueing work.
- Identity uniqueness is enforced atomically by a unique index on connection
  and trimmed/lowercased email. The supplied email is retained separately.
  Connections are nonempty and case-sensitive; passwords are not normalized.
- Each creation generates a stable `auth0|<UUID>` subject. Recreating a deleted
  identity generates a new subject.
- Passwords use asynchronous scrypt with a random 16-byte salt, a 64-byte key,
  N=131072, r=8 and p=1. Stored hashes use the `scrypt-v1` format and verification
  uses timing-safe comparison. Empty passwords cannot be created.
- Registration-gated signup is exposed over HTTP. Internal verification is
  available for the future token feature; token and administrative HTTP
  endpoints are not implemented.
- Signup metadata is stored as JSON with the identity, including any grants;
  legacy records without metadata are read as an empty object. Use synthetic
  data only. See [database signup](03-database-signup.md).
- Unknown identities and wrong passwords produce a credential mismatch.
  Corrupt stored records, unsupported hashes, and storage failures are explicit
  errors, not credential mismatches.
- Startup requires `MONGODB_URI`, opens storage, and creates the unique index
  before listening over HTTPS. Shutdown closes HTTP before database resources.

## Explicit reset

Run `pnpm identities:reset --confirm` from the repository root, adding
`--development` when using the source-watching Compose override.
Install dependencies and build the selected app image first; MongoDB must be
running. The CLI validates confirmation before doing anything, stops the
selected Compose app, and runs a one-off identity-only deletion. It leaves the
app stopped even if deletion fails. Restart explicitly with the selected
Compose run command.

Reset uses collection deletion, not database or volume deletion. It leaves
consumer-owned collections, registration-gate state, signing keys, tokens, and
sessions alone. It does not promise token/session revocation. The workflow
coordinates only its Compose project; do not run other database writers or
start the app concurrently with reset.

## Verification

- Internal integration tests create an identity, reconnect to MongoDB, and
  verify the original password and subject. They check concurrent duplicate
  rejection, connection isolation, corrupt data, and identity-only reset.
- Both Compose modes recreate the app and database while retaining the volume,
  verify the original credentials/subject, reset, restart, and confirm the
  identity is absent while sentinel consumer data remains.
- End-to-end sign-in criteria below remain dependent on the signup and password
  grant features; module-level verification does not establish HTTP sign-in.
- An identity created before restart signs in afterward with the same subject
  and credentials (FR-3; AC-5).
- After reset, the removed identity cannot sign in; consumer-owned data is
  unchanged (FR-3; AC-5).

## Open decisions

- Signup does not enforce a password-strength policy; HTTP validation and error
  mapping are described in [database signup](03-database-signup.md).
- Signing-key persistence is a separate lifecycle decision; persistent
  identities alone do not guarantee continued validity of older tokens.
