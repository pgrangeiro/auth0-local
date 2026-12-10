import { getTokenConfig } from '#infrastructure/config/token.config';
import { describe, expect, it } from 'vitest';

const environment = {
  API_AUDIENCE: 'https://api.example.test',
  PASSWORD_CONNECTION: 'Database',
};

describe('token configuration', () => {
  it('requires audience and connection and defaults to one hour', () => {
    expect(() => getTokenConfig({})).toThrow('API_AUDIENCE');
    expect(() => getTokenConfig({ API_AUDIENCE: 'test' })).toThrow(
      'PASSWORD_CONNECTION',
    );
    expect(getTokenConfig(environment)).toEqual({
      audience: environment.API_AUDIENCE,
      connection: environment.PASSWORD_CONNECTION,
      lifetimeSeconds: 3600,
    });
  });

  it.each(['1', '86400'])('accepts lifetime boundary %s', (value) => {
    expect(
      getTokenConfig({ ...environment, ACCESS_TOKEN_TTL_SECONDS: value })
        .lifetimeSeconds,
    ).toBe(Number(value));
  });

  it.each(['', '0', '-1', '86401', '1.5', 'Infinity', ' 30', 'abc'])(
    'rejects invalid lifetime %s',
    (value) => {
      expect(() =>
        getTokenConfig({ ...environment, ACCESS_TOKEN_TTL_SECONDS: value }),
      ).toThrow('ACCESS_TOKEN_TTL_SECONDS');
    },
  );
});
