const identityKey = (connection: string, email: string) => {
  if (!connection.trim()) throw new Error('Connection must not be empty');
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail) throw new Error('Email must not be empty');
  return { connection, normalizedEmail };
};

export { identityKey };
