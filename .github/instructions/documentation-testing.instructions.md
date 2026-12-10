---
applyTo: 'README.md, docs/**/*, tests/**/*, package.json, vitest.config.ts'
---

# Documentation, Testing, and Verification

- Keep `README.md` limited to project requirements, environment and configuration needs, setup, and runnable commands.
- Move architecture, application behavior, lifecycle flows, security design, testing conventions, and implementation details to focused Markdown files under `/docs`.
- Link relevant documentation from `README.md`. Keep setup commands and configuration tables accurate when scripts or environment variables change.
- Put source under `/src`, unit tests under `/tests/unit`, and HTTP/persistence integration tests under `/tests/integration`. Mirror the relevant source directories within each test root.
- Follow the domain/infrastructure layout in [Architecture](../../docs/architecture.md) when relocating tests. Domain use-case tests use fake repository/cryptography ports; concrete cryptography, configuration, and CLI tests belong under unit infrastructure areas.
- Keep API and Mongoose integration tests under their mirrored infrastructure areas. Preserve test-only lifecycle fixtures without creating test HTTP endpoints or automatic seeds.
- Use isolated `mongodb-memory-server` instances for MongoDB integration tests rather than depending on Compose.
- Docker lifecycle tests use `*.compose.test.ts` under integration infrastructure areas and run only through `pnpm test:compose`. Keep them excluded from the default suite; own temporary TLS and a unique Compose project with explicit teardown.
- Use pnpm and the existing tooling. Run relevant lint, formatting, typecheck, tests/coverage, and build checks; verify source and compiled execution when module resolution or startup changes.
- Keep dependency-boundary lint rules current when introducing aliases or moving modules. Documentation-only changes need formatting checks, not a full test run.
