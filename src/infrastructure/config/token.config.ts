type TokenConfig = {
  audience: string;
  connection: string;
  lifetimeSeconds: number;
};

const getTokenConfig = (environment: NodeJS.ProcessEnv): TokenConfig => {
  const audience = environment.API_AUDIENCE;
  const connection = environment.PASSWORD_CONNECTION;
  if (!audience?.trim()) throw new Error('API_AUDIENCE is required');
  if (!connection?.trim()) throw new Error('PASSWORD_CONNECTION is required');

  const value = environment.ACCESS_TOKEN_TTL_SECONDS;
  const lifetimeSeconds = value === undefined ? 3600 : Number(value);
  if (
    (value !== undefined && !/^\d+$/.test(value)) ||
    !Number.isSafeInteger(lifetimeSeconds) ||
    lifetimeSeconds < 1 ||
    lifetimeSeconds > 86400
  ) {
    throw new Error(
      'ACCESS_TOKEN_TTL_SECONDS must be an integer from 1 to 86400',
    );
  }
  return { audience, connection, lifetimeSeconds };
};

export { getTokenConfig, type TokenConfig };
