# Local HTTPS and browser access

## Outcome

Serve one trusted HTTPS issuer on a nonstandard port, reachable from the host
API process, local web client, iOS simulator, and Android emulator.

## Required behavior

- Use the same issuer URL across clients and the consumer API, including port
  and trailing slash. Platform-specific routing must not change token issuer
  expectations.
- Preserve certificate verification in every client and outbound connection.
- Allow the configured local browser origin to send signup and token requests,
  including required preflight requests.
- Keep development networking and trust changes separate from production.
  CORS does not provide network access control.
- Treat unreachable endpoints and untrusted certificates as failures.

## Verification

- Each supported platform and the consumer API reaches and trusts the issuer
  without disabling certificate verification (FR-1; AC-1).
- The configured web origin completes preflight and credential-bearing requests
  over HTTPS (FR-6; AC-8).

## Open decisions

- Hostname, DNS/routing mechanism, certificate authority, certificate mounting,
  and platform-specific trust setup.
- Whether Android trust requires a custom development build.
- Allowed browser origins and how they are configured.

The scaffold's loopback HTTP readiness endpoint is not an authentication
transport and does not satisfy this feature.
