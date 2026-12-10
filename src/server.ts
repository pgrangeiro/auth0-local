import { createReadinessServer } from './readiness.ts';

const server = createReadinessServer();
const host = process.env.HOST ?? '127.0.0.1';

server.listen(3000, host, () => {
  console.log(`Readiness server listening on ${host}:3000`);
});

const shutdown = () => {
  server.close((error) => {
    if (error) {
      console.error('Failed to close readiness server', error);
      process.exitCode = 1;
    }
  });
};

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
