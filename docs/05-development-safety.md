# Development isolation and safe failures

## Outcome

Keep identity simulation local-only and prevent sensitive
authentication data from appearing in storage or logs in unsafe forms.

## Required behavior

- Use only synthetic accounts; never commit credentials or private keys.
- Do not expose the simulator to real users or use it as a deployable identity provider.
- Preserve TLS certificate verification and consumer JWT validation.
- Keep authentication bodies, passwords, tokens, and signup grants out of logs,
  including proxy and container logging.
- Store passwords as hashes.
- Surface invalid input and operational failures explicitly; do not report
  successful authentication or signup when the outcome is unconfirmed.
- Do not weaken consumer client-origin validation to support local ports.

## Verification

- Local operation does not require disabling TLS or JWT validation, or
  broadening consumer origin rules (FR-7; AC-9).
- Authentication payloads and credentials are absent from logs during both
  successful and failed flows (FR-7; AC-9).
- Persisted passwords are hashes, not plaintext (FR-7).

## Open decisions

- Local-only enforcement, network binding, and configuration safeguards.
- Key and state ownership, filesystem permissions, and reset access controls.
- Safe operational diagnostics and exact error mapping.

These are cross-cutting requirements, not a feature to postpone until after
credential-bearing flows are implemented.
