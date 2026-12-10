import type { FastifyInstance } from 'fastify';

const registerCors = (
  app: FastifyInstance,
  allowedOrigins: readonly string[],
) => {
  app.addHook('onRequest', async (request, reply) => {
    const origin = request.headers.origin;
    if (origin !== undefined) {
      reply.header('Vary', 'Origin');
      if (!allowedOrigins.includes(origin)) {
        return reply.code(403).send();
      }
      reply.header('Access-Control-Allow-Origin', origin);
    }

    if (request.is404) {
      return reply.code(404).send();
    }
  });

  app.options('*', (request, reply) => {
    const requestedHeaders = request.headers['access-control-request-headers'];
    const headersAllowed =
      requestedHeaders === undefined ||
      requestedHeaders
        .split(',')
        .every((header) => header.trim().toLowerCase() === 'content-type');
    if (
      request.headers.origin === undefined ||
      !['/dbconnections/signup', '/oauth/token'].includes(
        request.raw.url ?? '',
      ) ||
      request.headers['access-control-request-method'] !== 'POST' ||
      !headersAllowed
    ) {
      return reply.code(403).send();
    }
    return reply
      .code(204)
      .headers({
        'Access-Control-Allow-Methods': 'POST',
        'Access-Control-Allow-Headers': 'Content-Type',
        Vary: 'Origin, Access-Control-Request-Method, Access-Control-Request-Headers',
      })
      .send();
  });
};

export { registerCors };
