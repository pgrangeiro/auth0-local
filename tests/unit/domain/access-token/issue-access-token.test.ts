import { IssueAccessTokenUseCase } from '#domain/access-token/issue-access-token.use-case';
import { afterEach, describe, expect, it, vi } from 'vitest';

describe('access token issuance', () => {
  afterEach(() => vi.useRealTimers());

  it('authenticates against the configured connection and signs distinct claims', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    const authenticate = vi.fn(async () => ({
      subject: 'auth0|synthetic',
      connection: 'Database',
      email: 'user@example.test',
    }));
    const sign = vi.fn(async (claims: { tokenId: string }) => claims.tokenId);
    const issue = new IssueAccessTokenUseCase(
      { execute: authenticate },
      { sign },
      'Database',
      3600,
    );
    const input = {
      username: ' User@Example.test ',
      password: ' synthetic-password ',
    };
    const first = await issue.execute(input);
    const second = await issue.execute(input);
    expect(authenticate).toHaveBeenCalledWith({
      connection: 'Database',
      email: input.username,
      password: input.password,
    });
    expect(sign).toHaveBeenCalledWith({
      subject: 'auth0|synthetic',
      issuedAt: 1767225600,
      expiresAt: 1767229200,
      tokenId: expect.any(String),
    });
    expect(first?.expiresIn).toBe(3600);
    expect(first?.accessToken).not.toBe(second?.accessToken);
  });

  it('does not sign mismatches and propagates operational failures', async () => {
    const sign = vi.fn(async () => 'synthetic-token');
    const mismatch = new IssueAccessTokenUseCase(
      { execute: async () => null },
      { sign },
      'Database',
      3600,
    );
    expect(
      await mismatch.execute({
        username: 'user@example.test',
        password: 'wrong',
      }),
    ).toBeNull();
    expect(sign).not.toHaveBeenCalled();
    const failure = new IssueAccessTokenUseCase(
      {
        execute: async () => {
          throw new Error('storage failed');
        },
      },
      { sign },
      'Database',
      3600,
    );
    await expect(
      failure.execute({ username: 'user@example.test', password: 'password' }),
    ).rejects.toThrow('storage failed');
    expect(sign).not.toHaveBeenCalled();
    const signingFailure = new IssueAccessTokenUseCase(
      {
        execute: async () => ({
          subject: 'auth0|synthetic',
          connection: 'Database',
          email: 'user@example.test',
        }),
      },
      {
        sign: async () => {
          throw new Error('signing failed');
        },
      },
      'Database',
      3600,
    );
    await expect(
      signingFailure.execute({
        username: 'user@example.test',
        password: 'password',
      }),
    ).rejects.toThrow('signing failed');
  });
});
