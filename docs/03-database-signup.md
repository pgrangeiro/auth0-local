# Database signup and registration gate

## Outcome

Create a test identity only after a consumer-owned registration check confirms
that signup is permitted.

## Contract

- `POST /dbconnections/signup` accepts JSON containing `client_id`,
  `connection`, `email`, `password`, and `user_metadata.signupGrant`.
- Success returns HTTP `200` with string `_id` and `email` fields.
- Before creating the identity, submit `signupGrant` and `signupEmail` to an
  external registration gate. The source contract uses
  `POST /invites/claim`; only HTTP `204` confirms the claim.
- This gate models the essential behavior of a blocking pre-user-registration
  Action. A general Auth0 Action runtime is not specified.

## State and failures

- Missing or invalid signup data must not create an identity.
- A rejected, unavailable, or unconfirmed gate response must fail signup
  without creating an identity.
- Claim confirmation and identity creation are separate operations. If creation
  fails after confirmation, report failure without claiming rollback or
  automatic recovery.
- Reject duplicates without a success-shaped response.

## Verification

- A confirmed gate permits identity creation with the documented success shape
  (FR-2; contributes to AC-2).
- Rejected and unconfirmed claims leave no new identity (FR-2; AC-3).
- A creation failure after claim confirmation reports failure without implying
  claim rollback (FR-2; AC-4).

## Open decisions

- Gate URL configuration, timeout, and exact transport-error mapping.
- Whether the gate path is fixed or configurable. Optional/ungated signup is
  not part of the current specification.
- Duplicate-user and malformed-request status codes and response bodies.
- Password-strength policy and client/connection HTTP validation. Identity
  matching is fixed by [test identities](02-test-identities.md): connection plus
  trimmed/lowercased email, preserving supplied email separately.
- Operational recovery after claim confirmation; automatic recovery is outside
  the current scope.
