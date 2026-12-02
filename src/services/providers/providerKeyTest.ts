import { redactProviderSecrets } from './secretRedaction';

export type MeteredTestProvider = 'serpapi' | 'searchapi';

export interface ProviderKeyTestResult {
  success: boolean;
  provider: MeteredTestProvider;
  message: string;
  searchesLeft?: number | null;
  planName?: string | null;
  statusCode?: number;
}

export async function testProviderApiKey(
  provider: MeteredTestProvider,
  apiKey: string
): Promise<ProviderKeyTestResult> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    return {
      success: false,
      provider,
      message: 'API key is required to test connection.',
      statusCode: 400,
    };
  }

  if (provider === 'serpapi') {
    const url = new URL('https://serpapi.com/account.json');
    url.searchParams.set('api_key', cleanKey);

    try {
      const res = await fetch(url.toString(), {
        method: 'GET',
        headers: { Accept: 'application/json' },
        cache: 'no-store',
        signal: AbortSignal.timeout(10_000),
      });

      let data: Record<string, unknown> | null = null;
      try {
        data = (await res.json()) as Record<string, unknown>;
      } catch {
        data = null;
      }

      if (!res.ok || (data && typeof data.error === 'string')) {
        const rawErr =
          (data && typeof data.error === 'string' && data.error) ||
          `SerpAPI returned HTTP ${res.status}`;
        return {
          success: false,
          provider,
          message: redactProviderSecrets(rawErr, [cleanKey]),
          statusCode: res.status === 401 ? 401 : 400,
        };
      }

      const searchesLeft =
        typeof data?.total_searches_left === 'number'
          ? data.total_searches_left
          : typeof data?.plan_searches_left === 'number'
          ? data.plan_searches_left
          : null;
      const planName = typeof data?.plan_name === 'string' ? data.plan_name : null;

      const detailParts: string[] = [];
      if (planName) detailParts.push(planName);
      if (searchesLeft !== null) detailParts.push(`${searchesLeft} searches left`);

      return {
        success: true,
        provider,
        searchesLeft,
        planName,
        message:
          detailParts.length > 0
            ? `SerpAPI key verified (${detailParts.join(' · ')})`
            : 'SerpAPI key verified',
      };
    } catch (err: any) {
      return {
        success: false,
        provider,
        message: redactProviderSecrets(
          err?.message || 'Network error connecting to SerpAPI',
          [cleanKey]
        ),
        statusCode: 400,
      };
    }
  }

  // SearchApi.io zero-quota account endpoint
  try {
    const res = await fetch('https://www.searchapi.io/api/v1/me', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${cleanKey}`,
        Accept: 'application/json',
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    });

    let data: Record<string, unknown> | null = null;
    try {
      data = (await res.json()) as Record<string, unknown>;
    } catch {
      data = null;
    }

    if (!res.ok || (data && typeof data.error === 'string')) {
      const rawErr =
        (data && typeof data.error === 'string' && data.error) ||
        (data && typeof data.message === 'string' && data.message) ||
        `SearchApi.io returned HTTP ${res.status}`;
      return {
        success: false,
        provider,
        message: redactProviderSecrets(rawErr, [cleanKey]),
        statusCode: res.status === 401 ? 401 : 400,
      };
    }

    const searchesLeft =
      typeof data?.remaining_searches === 'number'
        ? data.remaining_searches
        : typeof data?.searches_remaining === 'number'
        ? data.searches_remaining
        : typeof data?.credits_remaining === 'number'
        ? data.credits_remaining
        : null;
    const planName =
      typeof data?.plan_name === 'string'
        ? data.plan_name
        : typeof data?.plan === 'string'
        ? data.plan
        : null;

    const detailParts: string[] = [];
    if (planName) detailParts.push(planName);
    if (searchesLeft !== null) detailParts.push(`${searchesLeft} searches left`);

    return {
      success: true,
      provider,
      searchesLeft,
      planName,
      message:
        detailParts.length > 0
          ? `SearchApi.io key verified (${detailParts.join(' · ')})`
          : 'SearchApi.io key verified',
    };
  } catch (err: any) {
    return {
      success: false,
      provider,
      message: redactProviderSecrets(
        err?.message || 'Network error connecting to SearchApi.io',
        [cleanKey]
      ),
      statusCode: 400,
    };
  }
}