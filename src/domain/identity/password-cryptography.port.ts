interface PasswordCryptographyPort {
  hashPassword(password: string): Promise<string>;
  verifyPassword(password: string, hash: string): Promise<boolean>;
}

export { type PasswordCryptographyPort };
