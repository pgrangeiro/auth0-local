import type { AccessTokenProviderPort } from '#domain/access-token/access-token.provider.port';
import type { IssuedAccessToken } from '#domain/access-token/issued-access-token';
import type { AuthenticateIdentityUseCase } from '#domain/identity/authenticate-identity.use-case';
import { randomUUID } from 'node:crypto';

type IssueAccessTokenInput = {
  username: string;
  password: string;
};

class IssueAccessTokenUseCase {
  private readonly authenticate: Pick<AuthenticateIdentityUseCase, 'execute'>;
  private readonly tokens: AccessTokenProviderPort;
  private readonly connection: string;
  private readonly lifetimeSeconds: number;

  constructor(
    authenticate: Pick<AuthenticateIdentityUseCase, 'execute'>,
    tokens: AccessTokenProviderPort,
    connection: string,
    lifetimeSeconds: number,
  ) {
    this.authenticate = authenticate;
    this.tokens = tokens;
    this.connection = connection;
    this.lifetimeSeconds = lifetimeSeconds;
  }

  async execute(
    input: IssueAccessTokenInput,
  ): Promise<IssuedAccessToken | null> {
    const identity = await this.authenticate.execute({
      connection: this.connection,
      email: input.username,
      password: input.password,
    });
    if (!identity) return null;
    const issuedAt = Math.floor(Date.now() / 1000);
    const accessToken = await this.tokens.sign({
      subject: identity.subject,
      issuedAt,
      expiresAt: issuedAt + this.lifetimeSeconds,
      tokenId: randomUUID(),
    });
    return { accessToken, expiresIn: this.lifetimeSeconds };
  }
}

export { IssueAccessTokenUseCase, type IssueAccessTokenInput };
