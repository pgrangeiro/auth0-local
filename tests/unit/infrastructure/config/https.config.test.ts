import { getHttpsConfig } from '#infrastructure/config/https.config';
import { describe, expect, it } from 'vitest';

const environment = {
  TLS_CERT_PATH: '/test/cert.pem',
  TLS_KEY_PATH: '/test/key.pem',
};

describe('HTTPS configuration', () => {
  it('requires TLS files', () => {
    expect(() => getHttpsConfig({})).toThrow('TLS_CERT_PATH');
  });

  it.each([
    'http://localhost:8443/',
    'https://example.com:8443/',
    'https://localhost:8443/path',
    'https://localhost:8443/?query',
    'https://localhost:8443/#fragment',
    'https://user:password@localhost:8443/',
  ])('rejects an unsupported issuer %s', (issuer) => {
    expect(() => getHttpsConfig({ ...environment, ISSUER: issuer })).toThrow(
      'ISSUER',
    );
  });

  it.each([
    '*',
    'null',
    'https://*.example.com',
    'http://localhost:8081/',
    'http://localhost:8081/path',
    'http://localhost:8081?query',
    'http://user:password@localhost:8081',
  ])('rejects non-origin allowlist entry %s', (origin) => {
    expect(() =>
      getHttpsConfig({ ...environment, ALLOWED_ORIGINS: origin }),
    ).toThrow('ALLOWED_ORIGINS');
  });

  it('allows no browser origins unless explicitly configured', () => {
    expect(getHttpsConfig(environment).allowedOrigins).toEqual([]);
  });

  it('accepts a list of exact origins', () => {
    expect(
      getHttpsConfig({
        ...environment,
        ALLOWED_ORIGINS: 'http://localhost:8081, https://localhost:8082',
      }).allowedOrigins,
    ).toEqual(['http://localhost:8081', 'https://localhost:8082']);
  });
});
