# Planned features

This simulator is for local development only, not a deployable identity provider.
Use synthetic accounts; do not expose it to real users.

See [Architecture](architecture.md) for code organization, dependency boundaries,
composition, and testing guidance. Feature contracts are described below.

These documents describe the feature scope. Local HTTPS, CORS, persistent
identities, password verification, and explicit identity reset are implemented.
Signup and token endpoints are still planned; the project exposes only a
readiness endpoint, not working authentication routes.

The first version simulates a focused Auth0 database-signup and password-grant
flow for local web, iOS simulator, and Android emulator development. It is not
a complete Auth0 replacement. Physical devices and automated full consumer
authentication integration are outside this scope. CI checks local container
readiness and identity persistence/reset in both execution modes.

## Feature breakdown

| Feature                                                             | Scope                                               | Source requirements    |
| ------------------------------------------------------------------- | --------------------------------------------------- | ---------------------- |
| [Local HTTPS and browser access](01-local-https.md)                 | Shared issuer, certificate trust, networking, CORS  | FR-1, FR-6; AC-1, AC-8 |
| [Persistent test identities](02-test-identities.md)                 | Identity storage and explicit reset                 | FR-3; AC-5             |
| [Database signup and registration gate](03-database-signup.md)      | Signup contract and external pre-registration check | FR-2; AC-3, AC-4       |
| [Password grant and JWT verification](04-password-grant.md)         | Authentication, RS256 tokens, JWKS                  | FR-4, FR-5; AC-6, AC-7 |
| [Development isolation and safe failures](05-development-safety.md) | Local isolation, sensitive-data handling            | FR-7; AC-9             |
| [Local integration guide](06-integration-guide.md)                  | Runnable setup and full-flow verification           | FR-8; AC-2, AC-10      |

The identifiers retain traceability to the source specification. These
documents are self-contained and do not require that local specification or
any private repository.

## Boundaries and dependencies

- A **client** performs signup and sign-in; a **consumer API** verifies tokens
  and owns any application sessions and business data.
- The external registration gate is an application-specific integration, not
  a claim that Auth0 itself provides an invite-claim endpoint.
- HTTPS is a prerequisite for credential-bearing flows. Identity storage
  supports signup and authentication; the integration guide brings them
  together. Safety requirements apply to every feature.
- Consumer session exchange, replay handling, and business provisioning are
  not simulator endpoints. They can be verified by a consumer without being
  implemented here.
- Resolved choices and remaining questions are recorded in each feature;
  this breakdown does not select additional Auth0 features.
- Local success does not verify real Auth0 tenant settings or real-provider Actions.
