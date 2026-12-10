type HttpsConfig = {
  issuer: string;
  host: string;
  port: number;
  certPath: string;
  keyPath: string;
  allowedOrigins: readonly string[];
};

const getHttpsConfig = (environment: NodeJS.ProcessEnv): HttpsConfig => {
  const issuer = environment.ISSUER ?? 'https://localhost:8443/';
  if (issuer !== 'https://localhost:8443/') {
    throw new Error('ISSUER must be https://localhost:8443/');
  }

  const certPath = environment.TLS_CERT_PATH?.trim();
  const keyPath = environment.TLS_KEY_PATH?.trim();
  if (!certPath || !keyPath) {
    throw new Error('TLS_CERT_PATH and TLS_KEY_PATH are required');
  }

  const host = environment.HOST ?? '127.0.0.1';
  if (host !== '127.0.0.1' && host !== '0.0.0.0') {
    throw new Error('HOST must be 127.0.0.1 or 0.0.0.0');
  }

  const allowedOrigins = environment.ALLOWED_ORIGINS?.trim()
    ? environment.ALLOWED_ORIGINS.split(',').map((origin) => origin.trim())
    : [];
  for (const origin of allowedOrigins) {
    let url: URL;
    try {
      url = new URL(origin);
    } catch {
      throw new Error(
        'ALLOWED_ORIGINS must contain exact HTTP or HTTPS origins',
      );
    }
    if (
      !['http:', 'https:'].includes(url.protocol) ||
      url.origin !== origin ||
      url.hostname.includes('*')
    ) {
      throw new Error(
        'ALLOWED_ORIGINS must contain exact HTTP or HTTPS origins',
      );
    }
  }

  return { issuer, host, port: 8443, certPath, keyPath, allowedOrigins };
};

export { getHttpsConfig, type HttpsConfig };
