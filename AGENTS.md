# Agent Instructions

- Follow the matching path-scoped instructions in `.github/instructions/`; their `applyTo` frontmatter declares where they apply.
- This repository provides a local-development-only Auth0 simulator, not a deployable identity provider.
- Use synthetic test data only; never expose the simulator to real users. Never commit secrets, private keys, or credentials.
- Preserve HTTPS certificate verification and JWT validation; never introduce an authentication bypass to make local development work.
- Keep authentication request bodies, passwords, tokens, and signup grants out of logs. Store passwords as hashes, not plaintext.
- Keep the README's dependencies and run instructions accurate as the project develops. Add focused tests for behavior introduced or fixed.
