import type { CreateIdentityUseCase } from '#domain/identity/create-identity.use-case';
import type { Identity } from '#domain/identity/identity';
import type { JsonObject } from '#domain/identity/user-metadata';
import type {
  RegistrationGateProviderPort,
  RegistrationGateResult,
} from '#domain/registration-gate/registration-gate.provider.port';

type SignupInput = {
  clientId: string;
  connection: string;
  email: string;
  password: string;
  userMetadata: JsonObject;
};

class RegistrationGateError extends Error {
  readonly outcome: Exclude<RegistrationGateResult, 'confirmed'>;

  constructor(outcome: Exclude<RegistrationGateResult, 'confirmed'>) {
    super('Registration gate did not confirm signup');
    this.outcome = outcome;
  }
}

class SignupUseCase {
  private readonly gate: RegistrationGateProviderPort;
  private readonly createIdentity: Pick<CreateIdentityUseCase, 'execute'>;

  constructor(
    gate: RegistrationGateProviderPort,
    createIdentity: Pick<CreateIdentityUseCase, 'execute'>,
  ) {
    this.gate = gate;
    this.createIdentity = createIdentity;
  }

  async execute(input: SignupInput): Promise<Identity> {
    if (
      !input.clientId.trim() ||
      !input.connection.trim() ||
      !input.email.trim() ||
      !input.password
    ) {
      throw new Error('Invalid signup input');
    }
    const outcome = await this.gate.check({
      signupEmail: input.email,
      user_metadata: input.userMetadata,
    });
    if (outcome !== 'confirmed') throw new RegistrationGateError(outcome);
    return this.createIdentity.execute({
      connection: input.connection,
      email: input.email,
      password: input.password,
      userMetadata: input.userMetadata,
    });
  }
}

export { RegistrationGateError, SignupUseCase, type SignupInput };
