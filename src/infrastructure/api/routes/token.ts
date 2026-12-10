import type { IssueAccessTokenUseCase } from '#domain/access-token/issue-access-token.use-case';
import type { FastifyInstance } from 'fastify';
import type { JWK } from 'jose';
import { parse } from 'lossless-json';
import { z } from 'zod';

type TokenRoutes = {
  issue: Pick<IssueAccessTokenUseCase, 'execute'>;
  audience: string;
  jwks: { keys: JWK[] };
};

const nonBlank = z.string().refine((value) => value.trim().length > 0);
const tokenBodySchema = z
  .object({
    grant_type: nonBlank,
    client_id: nonBlank,
    audience: nonBlank,
    username: nonBlank,
    password: z.string().min(1),
    scope: z.string().optional(),
  })
  .passthrough();

const tokenError = (error: string, description: string) => ({
  error,
  error_description: description,
});
const invalidTokenRequest = tokenError(
  'invalid_request',
  'Invalid token request.',
);

const registerTokenRoutes = (app: FastifyInstance, token: TokenRoutes) => {
  app.register(async (scope) => {
    scope.removeContentTypeParser('application/json');
    scope.addContentTypeParser(
      'application/json',
      { parseAs: 'string' },
      (_request, body, done) => {
        let parsed: unknown;
        try {
          if (typeof body !== 'string') throw new Error('Invalid request body');
          parsed = parse(body, undefined, { parseNumber: Number });
        } catch {
          return done(
            Object.assign(new Error('Invalid token request'), {
              statusCode: 400,
            }),
            undefined,
          );
        }
        done(null, parsed);
      },
    );
    scope.post(
      '/oauth/token',
      {
        onRequest: async (_request, reply) => {
          reply
            .header('Cache-Control', 'no-store')
            .header('Pragma', 'no-cache');
        },
      },
      async (request, reply) => {
        const parsed = tokenBodySchema.safeParse(request.body);
        if (!parsed.success) return reply.code(400).send(invalidTokenRequest);
        const body = parsed.data;
        if (body.grant_type !== 'password')
          return reply
            .code(400)
            .send(
              tokenError('unsupported_grant_type', 'Unsupported grant type.'),
            );
        if (body.audience !== token.audience)
          return reply.code(400).send(invalidTokenRequest);
        if (body.scope)
          return reply
            .code(400)
            .send(tokenError('invalid_scope', 'Unsupported scope.'));

        try {
          const result = await token.issue.execute({
            username: body.username,
            password: body.password,
          });
          if (!result)
            return reply
              .code(400)
              .send(tokenError('invalid_grant', 'Invalid credentials.'));
          return reply.code(200).send({
            access_token: result.accessToken,
            token_type: 'Bearer',
            expires_in: result.expiresIn,
          });
        } catch {
          console.error('Token issuance failed');
          return reply
            .code(500)
            .send(tokenError('server_error', 'Token issuance failed.'));
        }
      },
    );

    scope.get('/.well-known/jwks.json', async (_request, reply) =>
      reply.header('Cache-Control', 'no-cache').send(token.jwks),
    );
  });
};

export { invalidTokenRequest, registerTokenRoutes, type TokenRoutes };
