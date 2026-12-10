class DuplicateIdentityError extends Error {
  constructor() {
    super('Identity already exists');
    this.name = 'DuplicateIdentityError';
  }
}

export { DuplicateIdentityError };
