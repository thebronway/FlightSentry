import { pinnedFetch } from '@/services/ssrfDnsGuard';

export interface PostJsonWebhookOptions {
  label: string;
  usePinnedFetch?: boolean;
  accept204?: boolean;
  timeoutMs?: number;
}

export async function postJsonWebhook(
  webhookUrl: string,
  payload: unknown,
  options: PostJsonWebhookOptions
): Promise<{ success: boolean; error?: string }> {
  const {
    label,
    usePinnedFetch = false,
    accept204 = true,
    timeoutMs = 10_000,
  } = options;

  try {
    const body = JSON.stringify(payload);
    const headers = { 'Content-Type': 'application/json' };

    const res = usePinnedFetch
      ? await pinnedFetch(webhookUrl, {
          method: 'POST',
          headers,
          body,
          timeoutMs,
        })
      : await fetch(webhookUrl, {
          method: 'POST',
          headers,
          body,
          signal: AbortSignal.timeout(timeoutMs),
        });

    if (res.ok || (accept204 && res.status === 204)) {
      return { success: true };
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const errText = (await res.text()).trim();
    const isHtml =
      contentType.includes('text/html') ||
      contentType.includes('application/xhtml+xml') ||
      /^<!doctype\s+html|^<html\b/i.test(errText);
    const detail = isHtml
      ? res.statusText || 'Endpoint rejected request (HTML error page returned)'
      : errText.replace(/\s+/g, ' ').slice(0, 200);

    return {
      success: false,
      error: detail ? `${label} HTTP ${res.status}: ${detail}` : `${label} HTTP ${res.status}`,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || `${label} request failed`,
    };
  }
}