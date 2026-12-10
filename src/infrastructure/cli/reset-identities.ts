import { getDatabaseUri } from '#infrastructure/config/mongodb.config';
import { initializeIdentityStore } from '#infrastructure/dependency-injection/initialize-identity-store';

const resetIdentities = async (
  args: readonly string[],
  environment: NodeJS.ProcessEnv,
) => {
  if (args.length !== 1 || args[0] !== '--confirm') {
    throw new Error('Identity reset requires --confirm');
  }
  const store = await initializeIdentityStore(getDatabaseUri(environment));
  try {
    return await store.repository.reset();
  } finally {
    await store.close();
  }
};

if (import.meta.main) {
  try {
    const count = await resetIdentities(process.argv.slice(2), process.env);
    console.log(
      `Removed ${count} simulator identities. The app remains stopped.`,
    );
  } catch {
    console.error(
      'Identity reset failed; confirmation and MongoDB are required',
    );
    process.exitCode = 1;
  }
}

export { resetIdentities };
