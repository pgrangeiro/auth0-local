import { PasswordScryptAdapter } from '#infrastructure/cryptography/password-scrypt.adapter';
import { describe, expect, it } from 'vitest';

describe('scrypt password adapter', () => {
  it('uses salted hashes, preserves password whitespace, and rejects unsupported hashes', async () => {
    const passwords = new PasswordScryptAdapter();
    const password = ' synthetic-test-password ';
    const first = await passwords.hashPassword(password);
    const second = await passwords.hashPassword(password);
    expect(first).not.toBe(second);
    expect(first).not.toContain(password);
    expect(await passwords.verifyPassword(password, first)).toBe(true);
    expect(await passwords.verifyPassword(password.trim(), first)).toBe(false);
    expect(await passwords.verifyPassword('', first)).toBe(false);
    await expect(passwords.hashPassword('')).rejects.toThrow('empty');
    await expect(
      passwords.verifyPassword(password, 'plaintext'),
    ).rejects.toThrow('hash');
    await expect(
      passwords.verifyPassword('', 'scrypt-v2$invalid'),
    ).rejects.toThrow('hash');
  });
});
