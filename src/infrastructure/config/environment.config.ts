import { configDotenv, populate } from 'dotenv';

const loadEnvironment = (environment: NodeJS.ProcessEnv): void => {
  const path = environment.DOTENV_CONFIG_PATH;
  if (path === '')
    throw new Error('Unable to load environment configuration file');
  const result = configDotenv({
    ...(path === undefined ? {} : { path }),
    processEnv: { DOTENV_CONFIG_DEBUG: 'false', DOTENV_CONFIG_QUIET: 'true' },
    quiet: true,
  });

  if (
    result.error &&
    !(
      path === undefined &&
      'code' in result.error &&
      String(result.error.code) === 'ENOENT'
    )
  ) {
    throw new Error('Unable to load environment configuration file');
  }
  if (result.parsed) populate(environment, result.parsed);
};

export { loadEnvironment };
