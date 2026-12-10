import type { FastifyInstance } from 'fastify';

const registerHealthRoute = (app: FastifyInstance) => {
  app.get(
    '/health',
    {
      schema: {
        response: {
          404: { type: 'null' },
          200: {
            type: 'object',
            required: ['status'],
            properties: { status: { type: 'string', const: 'ok' } },
            additionalProperties: false,
          },
        },
      },
    },
    (request, reply) => {
      if (request.raw.url !== '/health') {
        return reply.code(404).send();
      }
      return { status: 'ok' };
    },
  );
};

export { registerHealthRoute };
