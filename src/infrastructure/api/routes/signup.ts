import { DuplicateIdentityError } from '#domain/identity/duplicate-identity.error';
import {
  RegistrationGateError,
  type SignupUseCase,
} from '#domain/identity/signup.use-case';
import { isJsonObject, type JsonObject } from '#domain/identity/user-metadata';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

const nonBlankString = z.string().refine((value) => value.trim().length > 0);
const signupBodySchema = z
  .object({
    client_id: nonBlankString,
    connection: nonBlankString,
    email: nonBlankString,
    password: z.string().min(1),
    user_metadata: z.custom<JsonObject>(isJsonObject).optional(),
  })
  .passthrough()
  .refine(isJsonObject);
const invalidRequest = {
  error: 'invalid_request',
  error_description: 'Invalid signup request.',
};
const failure = (status: number, error: string, description: string) => ({
  status,
  body: { error, error_description: description },
});

const registerSignupRoute = (
  app: FastifyInstance,
  signup: Pick<SignupUseCase, 'execute'>,
) => {
  app.post('/dbconnections/signup', async (request, reply) => {
    const result = signupBodySchema.safeParse(request.body);
    if (!result.success) {
      return reply.code(400).send(invalidRequest);
    }
    const body = result.data;
    try {
      const identity = await signup.execute({
        clientId: body.client_id,
        connection: body.connection,
        email: body.email,
        password: body.password,
        userMetadata: body.user_metadata ?? {},
      });
      return reply
        .code(200)
        .send({ _id: identity.subject, email: identity.email });
    } catch (error) {
      let result;
      if (error instanceof DuplicateIdentityError) {
        result = failure(409, 'user_exists', 'Identity already exists.');
      } else if (error instanceof RegistrationGateError) {
        result =
          error.outcome === 'rejected'
            ? failure(403, 'access_denied', 'Signup was denied.')
            : failure(
                error.outcome === 'timeout' ? 504 : 502,
                'temporarily_unavailable',
                'Registration gate unavailable.',
              );
      } else {
        console.error('Signup failed');
        result = failure(500, 'server_error', 'Signup failed.');
      }
      return reply.code(result.status).send(result.body);
    }
  });
};

export { registerSignupRoute, invalidRequest };
