# Local integration guide

## Outcome

Provide verified instructions for running the local-only simulator and connecting a client
and consumer API without referring to private projects.

## Required documentation

- Dependencies, exact run commands, and configuration values.
- Issuer and audience alignment; local HTTPS trust and routing for web,
  iOS simulator, Android emulator, and the consumer API.
- Browser-origin setup, registration-gate configuration, persistent identity
  state, and explicit reset.
- Clear separation of implemented behavior, planned behavior, simulator
  limitations, and real-provider verification.
- Synthetic examples only, with no private repository links or application
  credentials.

## Full-flow verification

For a consumer implementing registration-gated signup and token exchange:

1. Obtain a valid registration grant from the consumer.
2. Create an identity through database signup after gate confirmation.
3. Authenticate and obtain a simulator-signed access token.
4. Have the consumer validate it and, where supported, exchange it for its
   own session and complete its own provisioning.

The consumer owns grant issuance, session exchange, and business provisioning;
the simulator does not implement those endpoints.

## Verification

- The documented flow completes using the published signup, password-grant,
  and JWKS contracts (FR-2, FR-4, FR-5; AC-2).
- A developer follows instructions on every supported platform, restarts
  without losing identities, and explicitly resets simulator identities
  (FR-8; AC-10).
- No instructions claim that simulator success verifies real Auth0 tenant
  settings or real-provider Actions.

## Open decisions

Local HTTPS, identity storage, registration-gated signup, password grant, and
JWKS are documented in their feature guides. Configure the consumer to validate
the simulator's exact issuer and audience and trust the local public CA without
disabling verification. The complete consumer session flow and mobile-platform
checks remain unverified.
