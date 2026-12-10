import type {
  RegistrationGateInput,
  RegistrationGateProviderPort,
  RegistrationGateResult,
} from '#domain/registration-gate/registration-gate.provider.port';

const deadlineMs = 5000;

class RegistrationGateHttpProviderAdapter implements RegistrationGateProviderPort {
  private readonly url: string;

  constructor(url: string) {
    this.url = url;
  }

  async check(input: RegistrationGateInput): Promise<RegistrationGateResult> {
    const signal = AbortSignal.timeout(deadlineMs);
    try {
      const response = await fetch(this.url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
        redirect: 'manual',
        signal,
      });
      await response.body?.cancel();
      if (response.status === 204) return 'confirmed';
      if (
        response.status >= 400 &&
        response.status < 500 &&
        response.status !== 408 &&
        response.status !== 429
      )
        return 'rejected';
      return 'unavailable';
    } catch {
      return signal.aborted ? 'timeout' : 'unavailable';
    }
  }
}

export { RegistrationGateHttpProviderAdapter };
