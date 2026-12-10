const getDatabaseUri = (environment: NodeJS.ProcessEnv): string => {
  const uri = environment.MONGODB_URI?.trim();
  if (!uri || !/^mongodb(?:\+srv)?:\/\/\S+$/.test(uri)) {
    throw new Error('MONGODB_URI must be a MongoDB connection URI');
  }
  return uri;
};

export { getDatabaseUri };
