import type { HttpsConfig } from '#infrastructure/config/https.config';
import { registerCors } from '#infrastructure/api/plugins/cors';
import { registerHealthRoute } from '#infrastructure/api/routes/health';
import {
  invalidRequest,
  registerSignupRoute,
} from '#infrastructure/api/routes/signup';
import {
  invalidTokenRequest,
  registerTokenRoutes,
  type TokenRoutes,
} from '#infrastructure/api/routes/token';
import type { SignupUseCase } from '#domain/identity/signup.use-case';
import formbody from '@fastify/formbody';
import Fastify from 'fastify';
import { readFileSync } from 'node:fs';

const buildApp = (
  config: HttpsConfig,
  signup: Pick<SignupUseCase, 'execute'>,
  token: TokenRoutes,
) => {
  const app = Fastify({
    https: {
      cert: readFileSync(config.certPath),
      key: readFileSync(config.keyPath),
    },
    logger: false,
    exposeHeadRoutes: false,
    onProtoPoisoning: 'ignore',
    onConstructorPoisoning: 'ignore',
  });

  registerCors(app, config.allowedOrigins);
  app.register(formbody);
  app.setErrorHandler((error, request, reply) => {
    const status =
      error instanceof Error &&
      'statusCode' in error &&
      typeof error.statusCode === 'number' &&
      Number.isInteger(error.statusCode) &&
      error.statusCode >= 400 &&
      error.statusCode <= 599
        ? error.statusCode
        : 500;
    if (status >= 500) {
      console.error('HTTPS request failed');
    }
    if (request.routeOptions.url === '/dbconnections/signup' && status === 400)
      return reply.code(400).send(invalidRequest);
    if (request.routeOptions.url === '/oauth/token' && status === 400)
      return reply.code(400).send(invalidTokenRequest);
    return reply.code(status).send();
  });
  app.setNotFoundHandler((request, reply) => reply.code(404).send());
  registerHealthRoute(app);
  registerSignupRoute(app, signup);
  registerTokenRoutes(app, token);
  return app;
};

export { buildApp };
