import { buildApp } from '#src/app';
import { getHttpsConfig } from '#src/config';

const config = getHttpsConfig(process.env);
const app = buildApp(config);

try {
  await app.listen({ port: config.port, host: config.host });
  console.log('Local development only; not a deployable identity provider.');
  console.log(`HTTPS readiness server listening at ${config.issuer}`);
} catch {
  console.error('HTTPS server failed to listen');
  process.exitCode = 1;
}

const shutdown = async () => {
  try {
    await app.close();
  } catch {
    console.error('Failed to close HTTPS server');
    process.exitCode = 1;
  }
};

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
