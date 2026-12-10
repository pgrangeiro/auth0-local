import { buildApp } from '#src/app';
import { getHttpsConfig } from '#src/config';
import { connectIdentityStore, getDatabaseUri } from '#src/persistence/mongodb';

let app: ReturnType<typeof buildApp> | undefined;
let store: Awaited<ReturnType<typeof connectIdentityStore>> | undefined;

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
  store = await connectIdentityStore(uri);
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
    console.error('Failed to close simulator resources after startup failure');
  }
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
