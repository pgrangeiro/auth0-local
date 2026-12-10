import type {
  AccessTokenClaims,
  AccessTokenProviderPort,
} from '#domain/access-token/access-token.provider.port';
import {
  calculateJwkThumbprint,
  exportJWK,
  importPKCS8,
  SignJWT,
  type JWK,
} from 'jose';
import { createPrivateKey } from 'node:crypto';

class AccessTokenJoseProviderAdapter implements AccessTokenProviderPort {
  private readonly key: CryptoKey;
  private readonly publicJwk: JWK & { kid: string };
  private readonly issuer: string;
  private readonly audience: string;

  private constructor(
    key: CryptoKey,
    publicJwk: JWK & { kid: string },
    issuer: string,
    audience: string,
  ) {
    this.key = key;
    this.publicJwk = publicJwk;
    this.issuer = issuer;
    this.audience = audience;
  }

  static async create(
    privatePem: string,
    issuer: string,
    audience: string,
  ): Promise<AccessTokenJoseProviderAdapter> {
    const keyObject = createPrivateKey(privatePem);
    if (
      keyObject.asymmetricKeyType !== 'rsa' ||
      (keyObject.asymmetricKeyDetails?.modulusLength ?? 0) < 2048
    )
      throw new Error('Invalid signing key');
    const key = await importPKCS8(privatePem, 'RS256', { extractable: true });
    const exported = await exportJWK(key);
    if (exported.kty !== 'RSA' || !exported.n || !exported.e)
      throw new Error('Invalid signing key');
    const material = { kty: 'RSA', n: exported.n, e: exported.e };
    const kid = await calculateJwkThumbprint(material);
    const publicJwk = { ...material, kid, use: 'sig', alg: 'RS256' };
    return new AccessTokenJoseProviderAdapter(key, publicJwk, issuer, audience);
  }

  publicKeys(): { keys: JWK[] } {
    return { keys: [{ ...this.publicJwk }] };
  }

  async sign(claims: AccessTokenClaims): Promise<string> {
    return new SignJWT()
      .setProtectedHeader({ alg: 'RS256', typ: 'JWT', kid: this.publicJwk.kid })
      .setIssuer(this.issuer)
      .setAudience(this.audience)
      .setSubject(claims.subject)
      .setIssuedAt(claims.issuedAt)
      .setExpirationTime(claims.expiresAt)
      .setJti(claims.tokenId)
      .sign(this.key);
  }
}

export { AccessTokenJoseProviderAdapter };
