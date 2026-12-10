import type { JsonObject } from '#domain/identity/user-metadata';

type RegistrationGateInput = {
  signupEmail: string;
  user_metadata: JsonObject;
  password: string;
  client_id: string;
};

type RegistrationGateResult =
  'confirmed' | 'rejected' | 'unavailable' | 'timeout';

interface RegistrationGateProviderPort {
  check(input: RegistrationGateInput): Promise<RegistrationGateResult>;
}

export {
  type RegistrationGateInput,
  type RegistrationGateResult,
  type RegistrationGateProviderPort,
};
