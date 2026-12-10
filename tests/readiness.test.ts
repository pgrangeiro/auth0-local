import { once } from 'node:events';
import { afterEach, describe, expect, it } from 'vitest';
import { createReadinessServer } from '../src/readiness.ts';

describe('readiness server', () => {
  const server = createReadinessServer();

  afterEach(async () => {
    if (server.listening) {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
  });

  const start = async () => {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    if (address === null || typeof address === 'string') {
      throw new Error('Readiness server did not bind to a TCP port');
    }
    return `http://127.0.0.1:${address.port}`;
  };

  it('reports readiness', async () => {
    const response = await fetch(`${await start()}/health`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'ok' });
  });

  it('rejects authentication requests rather than simulating them', async () => {
    const response = await fetch(`${await start()}/oauth/token`, {
      method: 'POST',
    });

    expect(response.status).toBe(404);
  });
});
