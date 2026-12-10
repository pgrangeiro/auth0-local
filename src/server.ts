import { buildApp } from '#infrastructure/api/app';
import { getHttpsConfig } from '#infrastructure/config/https.config';
import { getDatabaseUri } from '#infrastructure/config/mongodb.config';
import {
  initializeIdentityStore,
  type IdentityStore,
} from '#infrastructure/dependency-injection/initialize-identity-store';

const startServer = async (): Promise<void> => {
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
    app = buildApp(config);
    store = await initializeIdentityStore(uri);
    await app.listen({ port: config.port, host: config.host });
    console.log('Local development only; not a deployable identity provider.');
    console.log(`HTTPS readiness server listening at ${config.issuer}`);
  } catch {
    console.error(
      'Simulator startup failed; check HTTPS and MongoDB configuration',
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
