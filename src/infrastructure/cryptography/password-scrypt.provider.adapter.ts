import type { PasswordCryptographyProviderPort } from '#domain/cryptography/password-cryptography.provider.port';
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

const cost = 131072;
const blockSize = 8;
const parallelism = 1;
const saltLength = 16;
const keyLength = 64;
const maxmem = 256 * 1024 * 1024;
const scryptHashPattern = /^scrypt-v1\$([a-f0-9]{32})\$([a-f0-9]{128})$/;

const derive = (password: string, salt: Buffer): Promise<Buffer> =>
  new Promise((resolve, reject) => {
    scrypt(
      password,
      salt,
      keyLength,
      { N: cost, r: blockSize, p: parallelism, maxmem },
      (error, key) => {
        if (error) reject(error);
        else resolve(key);
      },
    );
  });

class PasswordScryptProviderAdapter implements PasswordCryptographyProviderPort {
  async hashPassword(password: string): Promise<string> {
    if (!password) throw new Error('Password must not be empty');
    const salt = randomBytes(saltLength);
    const key = await derive(password, salt);
    return `scrypt-v1$${salt.toString('hex')}$${key.toString('hex')}`;
  }

  async verifyPassword(password: string, hash: string): Promise<boolean> {
    const parts = scryptHashPattern.exec(hash);
    if (!parts?.[1] || !parts[2]) {
      throw new Error('Invalid or unsupported password hash');
    }
    if (!password) return false;
    const key = await derive(password, Buffer.from(parts[1], 'hex'));
    return timingSafeEqual(key, Buffer.from(parts[2], 'hex'));
  }
}

export { PasswordScryptProviderAdapter, scryptHashPattern };
