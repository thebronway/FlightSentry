import { assertSafeResolvedHost } from '@/services/ssrfDnsGuard';

export const sendGenericWebhook = async (
  webhookUrl: string,
  title: string,
  body: string
): Promise<{ success: boolean; error?: string }> => {
  try {
    await assertSafeResolvedHost(webhookUrl);

    const payload = {
      title,
      body,
      message: body,
      format: 'markdown',
      type: 'info',
      timestamp: new Date().toISOString(),
    };

    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
    });

    if (res.ok || res.status === 204) {
      return { success: true };
    }

    const errText = (await res.text()).trim();
    const isHtml = /^<!doctype\s+html|^<html\b/i.test(errText);
    const detail = isHtml
      ? res.statusText || 'Endpoint rejected request (HTML error page returned)'
      : errText.replace(/\s+/g, ' ').slice(0, 200);
    return {
      success: false,
      error: detail ? `Generic Webhook HTTP ${res.status}: ${detail}` : `Generic Webhook HTTP ${res.status}`,
    };
  } catch (err: any) {
    return { success: false, error: err.message || 'Generic webhook request failed' };
  }
};