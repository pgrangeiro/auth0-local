import { IssueAccessTokenUseCase } from '#domain/access-token/issue-access-token.use-case';
import { SignupUseCase } from '#domain/identity/signup.use-case';
import { buildApp } from '#infrastructure/api/app';
import { loadEnvironment } from '#infrastructure/config/environment.config';
import { getHttpsConfig } from '#infrastructure/config/https.config';
import { getDatabaseUri } from '#infrastructure/config/mongodb.config';
import { getRegistrationGateUrl } from '#infrastructure/config/registration-gate.config';
import { getTokenConfig } from '#infrastructure/config/token.config';
import { initializeAuthenticationFlows } from '#infrastructure/dependency-injection/initialize-authentication-flows';
import { initializeIdentities } from '#infrastructure/dependency-injection/initialize-identities';
import {
  initializeIdentityStore,
  type IdentityStore,
} from '#infrastructure/dependency-injection/initialize-identity-store';
import { initializeSigningKey } from '#infrastructure/dependency-injection/initialize-signing-key';
import { RegistrationGateHttpProviderAdapter } from '#infrastructure/gateways/registration-gate-http.provider.adapter';
import { ConsoleFlowLoggerAdapter } from '#infrastructure/logging/console-flow-logger.adapter';

const startServer = async (): Promise<void> => {
  try {
    loadEnvironment(process.env);
  } catch {
    console.error('Unable to load environment configuration file');
    process.exitCode = 1;
    return;
  }

  let app: ReturnType<typeof buildApp> | undefined;
  let store: IdentityStore | undefined;

  const closeResources = async () => {
    try {
      await app?.close();
    } finally {
      await store?.close();
    }
  };

  try {
    const config = getHttpsConfig(process.env);
    const uri = getDatabaseUri(process.env);
    const gateUrl = getRegistrationGateUrl(process.env);
    const tokenConfig = getTokenConfig(process.env);
    store = await initializeIdentityStore(uri);
    const identities = initializeIdentities(store.repository);
    const signer = await initializeSigningKey(
      uri,
      config.issuer,
      tokenConfig.audience,
    );
    const flows = initializeAuthenticationFlows(
      new SignupUseCase(
        new RegistrationGateHttpProviderAdapter(gateUrl),
        identities.createIdentity,
      ),
      new IssueAccessTokenUseCase(
        identities.authenticateIdentity,
        signer,
        tokenConfig.connection,
        tokenConfig.lifetimeSeconds,
      ),
      new ConsoleFlowLoggerAdapter(),
    );
    app = buildApp(config, flows.signup, {
      audience: tokenConfig.audience,
      issue: flows.issue,
      jwks: signer.publicKeys(),
    });
    await app.listen({ port: config.port, host: config.host });
    console.log('Local development only; not a deployable identity provider.');
    console.log(`HTTPS readiness server listening at ${config.issuer}`);
  } catch {
    console.error(
      'Simulator startup failed; check HTTPS, MongoDB, registration gate and token configuration',
    );
    process.exitCode = 1;
    try {
      await closeResources();
    } catch {
      console.error(
        'Failed to close simulator resources after startup failure',
      );
    }
    return;
  }

  let shuttingDown = false;
  const shutdown = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    try {
      await closeResources();
    } catch {
      console.error('Failed to close simulator resources');
      process.exitCode = 1;
    }
  };

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
};

if (import.meta.main) {
  await startServer();
}

export { startServer };
