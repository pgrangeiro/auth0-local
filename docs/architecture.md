# Architecture

## Organization

The organization uses feature-grouped domain code and hexagonal
boundaries. Use cases live beside their domain feature, not in a separate
application layer. Infrastructure implements ports and owns framework,
database, cryptographic, HTTP, CLI, and startup details.

The implemented structure separates domain responsibilities from concrete
adapters and explicit composition:

```text
src/
  domain/
    access-token/
      access-token.provider.port.ts
      issue-access-token.use-case.ts
      issued-access-token.ts
    cryptography/
      password-cryptography.provider.port.ts
    identity/
      identity.ts
      identity-credentials.ts
      identity-key.ts
      duplicate-identity.error.ts
      identity.repository.port.ts
      user-metadata.ts
      signup.use-case.ts
      create-identity.use-case.ts
      authenticate-identity.use-case.ts
    logging/
      flow-logger.port.ts
      log-flow.decorator.ts
    registration-gate/
      registration-gate.provider.port.ts
  infrastructure/
    api/
      app.ts
      plugins/cors.ts
      routes/health.ts
      routes/signup.ts
      routes/token.ts
    config/
      environment.config.ts
      https.config.ts
      mongodb.config.ts
      registration-gate.config.ts
      token.config.ts
    cryptography/
      password-scrypt.provider.adapter.ts
      access-token-jose.provider.adapter.ts
    gateways/
      registration-gate-http.provider.adapter.ts
    logging/
      console-flow-logger.adapter.ts
    persistence/
      database-mongoose.connection.adapter.ts
      signing-key.model.ts
      identity/
        identity.model.ts
        identity-mongoose.repository.adapter.ts
    dependency-injection/
      initialize-authentication-flows.ts
      initialize-identity-store.ts
      initialize-identities.ts
      initialize-signing-key.ts
    cli/
      reset-compose.ts
      reset-identities.ts
  server.ts
tests/
  unit/
    domain/access-token/
    domain/identity/
    infrastructure/config/
    infrastructure/cryptography/
    infrastructure/cli/
  integration/
    infrastructure/api/
    infrastructure/persistence/identity/
    fixtures/
```

Create folders only for implemented responsibilities.
Do not add an application directory, generic shared layer, or DI framework.

## Dependency direction

```text
HTTP / CLI / composition
          |
          v
Domain use cases -> domain ports
                         ^
                         |
               infrastructure adapters
```

Domain does not import infrastructure, Fastify, Mongoose, MongoDB, or transport
types. Use cases accept ports explicitly and return domain types. Node built-ins
are permitted for focused framework-independent operations such as UUID
generation. There is no requirement to invent an ID-provider port for that use.

Infrastructure may import domain contracts. Composition factories can construct
both use cases and adapters. Dependencies and cleanup ownership are explicit;
there is no global service locator or global Mongoose connection.

## Domain and use cases

Keep entities, credential state, ports, errors, and use cases in separate,
intention-revealing files. Public `Identity` contains subject, connection, and
supplied email. Framework-neutral `IdentityCredentials` adds the normalized
matching key and password hash, not Mongoose documents or MongoDB identifiers.
Never return credential state from public interfaces.

`IdentityRepositoryPort` owns identity insertion, lookup, and explicit
identity-only deletion. `PasswordCryptographyProviderPort` owns password hashing and
verification contracts. Creation and authentication use cases depend on those
ports instead of concrete adapters.
The signup use case checks a registration gate before identity creation. The
gate port receives synthetic signup data and returns explicit outcomes.
The token use case authenticates through the identity use case and signs
through an access-token provider port.

Preserve connection-scoped normalized-email uniqueness, case-sensitive
connections, original email, stable `auth0|<UUID>` subjects, and unmodified
password input. Incorrect credentials are a mismatch; storage, corrupt-record,
and cryptographic failures remain errors.

Name use cases with `UseCase` and `.use-case.ts`, ports with `Port` and
`.port.ts`, and adapters with `Adapter` and `.adapter.ts`. Entities and errors
keep natural names rather than artificial role suffixes.

## Infrastructure

- **API:** Fastify app construction, HTTPS certificate loading, CORS hooks,
  health routes, Zod request schemas, and HTTP error mapping. Keep app
  construction separate from socket binding so integration tests can use
  `app.inject()`.
- **Configuration:** startup-owned dotenv loading and typed environment
  validation. Domain and route code must not read `process.env`.
- **Cryptography:** the scrypt adapter owns its existing cost parameters,
  versioned salt/hash format, and timing-safe verification. Share format
  validation where required rather than duplicating it. The JOSE adapter signs
  access tokens and exposes public JWK material only.
- **Gateways:** the registration gate adapter sends the configured local
  request with a bounded timeout, no redirects or retries, and verified HTTPS.
- **Flow logging:** a domain port and wrapper emit fixed flow, state, and
  duration fields for signup and token issuance. A console adapter is injected
  at composition; arguments, results, and raw errors are never logged.
- **Persistence:** the connection adapter owns isolated connection lifetime and
  finite timeouts. The identity model owns schema and index declarations; the
  repository adapter owns queries, raw-record mapping/validation, duplicate-key
  translation, and identity-only reset. A separate singleton model stores the
  local signing key.
- **Composition:** `initialize-identity-store` connects storage and ensures
  indexes before returning a repository and cleanup handle.
  `initialize-identities` constructs the two use cases with repository and
  password adapters. `initialize-signing-key` atomically initializes the
  persisted key using a short-lived connection. `initialize-authentication-flows`
  wraps signup and token issuance with the flow logger. Prefer a few focused
  factories over many initializer files.
- **CLI:** confirmation, process execution, fixed diagnostics, and explicit
  resource cleanup. Simple administrative deletion can invoke the repository's
  reset capability without a one-line use-case wrapper.

Mongoose must preserve `auth0_local.identities`, existing record fields, the
compound uniqueness index, disabled buffering, and connection-local models.
Do not use automatic index synchronization that drops indexes or introduce
record migrations as part of organization work.

## Lifecycle and safety

The executable server validates configuration, creates adapters, initializes
storage/indexes, and then listens. Shutdown stops HTTP before closing storage;
startup failure also releases resources. Keep diagnostics fixed and free of
request bodies, passwords, hashes, tokens, grants, and connection strings.

Reset requires confirmation before stopping the selected Compose app, removes
only identities, and leaves the app stopped. It does not reset consumer data,
registration-gate state, signing keys, sessions, or tokens, and does not promise
revocation or coordination of independently started writers.

Both compiled and source-watching execution are local development workflows.
Preserve verified HTTPS, host-loopback port publication, existing container
binding, non-root execution, and synthetic-data-only use. Do not modify trust
stores automatically or add TLS/JWT bypasses.

## Imports and execution

Package imports are `#domain/*`, `#infrastructure/*`, and `#server`.
Resolve source `.ts` files with the `development` condition and compiled `.js`
files by default. Do not advertise an unused application alias.

When moving code, update Node package imports, TypeScript, Vitest, executable
scripts, CLI process arguments, and CI paths together.
Keep third-party and `node:` imports unchanged. Source commands use
`--conditions=development`; compiled execution does not.

## Tests

Mirror source responsibilities under `tests/unit` and `tests/integration`.
Domain use-case tests use fake ports and do not invoke Mongoose or concrete
cryptography. Cryptography adapter tests verify actual salt/hash behavior and
failure cases. Persistence tests use isolated `mongodb-memory-server` instances;
API tests use injection where possible and focused trusted-HTTPS checks.

The separately selected `pnpm test:compose` suite owns Docker startup, synthetic
TLS, container recreation, confirmation checks, and identity-only reset.
Its `*.compose.test.ts` files are excluded from the default suite. CI runs it
for both execution modes; cleanup targets only its unique Compose project.

Preserve coverage for legacy stored records, independent connections,
concurrent duplicate rejection, reset isolation, corrupt data, and explicit
failures. Keep the Docker lifecycle fixture as test-only code; do not expose
test endpoints or seed accounts automatically.

When changing organization, verify aliases and boundary linting, quality
checks, both Docker modes, persistence across container recreation, and
confirmed stopped-app reset using task-owned synthetic resources.

## Scope

This is a local development simulator, not a deployable identity provider.
Key rotation, revocation, and a complete DDD framework are not implemented.
Feature behavior is specified separately in the [feature index](README.md).
