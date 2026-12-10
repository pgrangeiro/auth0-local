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

## Verification

- An identity created before restart signs in afterward with the same subject
  and credentials (FR-3; AC-5).
- After reset, the removed identity cannot sign in; consumer-owned data is
  unchanged (FR-3; AC-5).

## Open decisions

- Storage technology, location, and Docker persistence configuration.
- Identity uniqueness and email normalization rules.
- Reset interface, confirmation, and behavior during concurrent requests.
- Signing-key persistence is a separate lifecycle decision; persistent
  identities alone do not guarantee continued validity of older tokens.
