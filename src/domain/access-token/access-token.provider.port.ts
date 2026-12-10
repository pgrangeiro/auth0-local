type AccessTokenClaims = {
  subject: string;
  issuedAt: number;
  expiresAt: number;
  tokenId: string;
};

interface AccessTokenProviderPort {
  sign(claims: AccessTokenClaims): Promise<string>;
}

export { type AccessTokenClaims, type AccessTokenProviderPort };
