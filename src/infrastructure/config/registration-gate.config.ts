const getRegistrationGateUrl = (environment: NodeJS.ProcessEnv): string => {
  const value = environment.REGISTRATION_GATE_URL?.trim();
  if (!value) throw new Error('REGISTRATION_GATE_URL is required');
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error('REGISTRATION_GATE_URL must be an HTTP or HTTPS URL');
  }
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.hash
  ) {
    throw new Error(
      'REGISTRATION_GATE_URL must be an HTTP or HTTPS URL without credentials or fragment',
    );
  }
  return url.href;
};

export { getRegistrationGateUrl };
