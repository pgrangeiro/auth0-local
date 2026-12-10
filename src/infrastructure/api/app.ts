import type { HttpsConfig } from '#infrastructure/config/https.config';
import { registerCors } from '#infrastructure/api/plugins/cors';
import { registerHealthRoute } from '#infrastructure/api/routes/health';
import {
  invalidRequest,
  registerSignupRoute,
} from '#infrastructure/api/routes/signup';
import type { SignupUseCase } from '#domain/identity/signup.use-case';
import Fastify from 'fastify';
import { readFileSync } from 'node:fs';

const buildApp = (
  config: HttpsConfig,
  signup: Pick<SignupUseCase, 'execute'>,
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
    return reply.code(status).send();
  });
  app.setNotFoundHandler((request, reply) => reply.code(404).send());
  registerHealthRoute(app);
  registerSignupRoute(app, signup);
  return app;
};

export { buildApp };
