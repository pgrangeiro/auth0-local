---
applyTo: 'src/**/*'
---

# Architecture

- Follow [Architecture](../../docs/architecture.md). Update imports and executable paths together when moving existing modules.
- Group domain entities, framework-neutral credential state, errors, matching rules, ports, and use cases by feature under `src/domain`. Keep use cases beside their feature; do not add an application layer.
- Domain must not import infrastructure, Fastify, Mongoose, MongoDB, transport types, or concrete adapters. Focused Node built-ins are allowed.
- Define returned domain types in their own files. Never expose Mongoose documents, MongoDB identifiers, or password hashes as public identity results.
- Use explicit constructor/factory dependencies. Use cases depend on ports, not a service locator or DI container.
- Put HTTP construction/hooks/routes under `src/infrastructure/api`, configuration under `config`, cryptographic implementations under `cryptography`, Mongoose adapters under `persistence`, and executable administrative adapters under `cli`.
- Keep Mongoose connection ownership, schema/model declarations, and repository queries/mapping separate. Name model files with the entity first and `.model.ts`; preserve the existing database, collection, record shape, indexes, and isolated connections.
- Name use cases with `UseCase` and `.use-case.ts`, ports with `Port` and `.port.ts`, and adapters with `Adapter` and `.adapter.ts`. Entities and errors keep natural names.
- Wire adapters/use cases with a few focused factories under `infrastructure/dependency-injection`. Keep socket startup and shutdown at `src/server.ts`; initialize storage before listening and close HTTP before storage.
- Do not create empty layers, generic shared modules, events, aggregates, or one-line wrappers solely for architectural symmetry.
- Preserve local-only networking, TLS/JWT validation, synthetic-data rules, safe diagnostics, and existing API/reset behavior during moves.
