export interface ParsedJsonResponse<T = Record<string, any>> {
  ok: boolean;
  status: number;
  data: T | null;
  errorMessage: string | null;
  isHtmlError: boolean;
}

const GATEWAY_STATUS_HINTS: Record<number, string> = {
  502: 'Bad Gateway',
  503: 'Service Unavailable',
  504: 'Gateway Timeout',
};

function isHtmlPayload(contentType: string, rawText: string): boolean {
  const lowerType = contentType.toLowerCase();
  if (lowerType.includes('text/html') || lowerType.includes('application/xhtml+xml')) {
    return true;
  }
  return /^\s*(?:<!doctype\s+html|<html\b|<head\b|<body\b)/i.test(rawText);
}

export function extractErrorMessage(errorField: unknown): string | null {
  if (typeof errorField === 'string' && errorField.trim()) {
    return errorField.trim();
  }
  if (Array.isArray(errorField)) {
    const msgs = errorField
      .map((item: any) => (typeof item === 'string' ? item : item?.message))
      .filter((msg): msg is string => typeof msg === 'string' && msg.trim().length > 0);
    if (msgs.length > 0) return msgs.join('; ');
  }
  if (errorField && typeof errorField === 'object' && 'message' in errorField) {
    const msg = (errorField as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) return msg.trim();
  }
  return null;
}

function formatHttpFallbackError(
  status: number,
  statusText: string,
  isHtml: boolean,
  fallbackMessage: string
): string {
  const gatewayHint = GATEWAY_STATUS_HINTS[status];
  if (gatewayHint) {
    return `Server gateway error (HTTP ${status}: ${statusText || gatewayHint}). Please retry in a moment.`;
  }
  if (isHtml) {
    const suffix = statusText ? `: ${statusText}` : '';
    return `Unexpected HTML error page from server (HTTP ${status}${suffix}).`;
  }
  if (status > 0) {
    const suffix = statusText ? ` ${statusText}` : '';
    return `${fallbackMessage} (HTTP ${status}${suffix})`;
  }
  return fallbackMessage;
}

/**
 * Safely reads a Fetch `Response` expecting JSON, translating HTML reverse-proxy/gateway
 * error pages (502/503/504) and malformed payloads into clean HTTP status messages
 * instead of throwing raw `JSON.parse` syntax errors.
 */
export async function readJsonResponse<T = Record<string, any>>(
  res: Response,
  fallbackMessage = 'Request failed'
): Promise<ParsedJsonResponse<T>> {
  const contentType = res.headers.get('content-type') || '';
  const statusText = (res.statusText || '').trim();
  let rawText = '';

  try {
    rawText = await res.text();
  } catch {
    return {
      ok: false,
      status: res.status,
      data: null,
      errorMessage: formatHttpFallbackError(res.status, statusText, false, fallbackMessage),
      isHtmlError: false,
    };
  }

  const trimmed = rawText.trim();
  const htmlDetected = isHtmlPayload(contentType, trimmed);

  if (htmlDetected) {
    return {
      ok: false,
      status: res.status,
      data: null,
      errorMessage: formatHttpFallbackError(res.status, statusText, true, fallbackMessage),
      isHtmlError: true,
    };
  }

  if (!trimmed) {
    return {
      ok: res.ok,
      status: res.status,
      data: null,
      errorMessage: res.ok
        ? null
        : formatHttpFallbackError(res.status, statusText, false, fallbackMessage),
      isHtmlError: false,
    };
  }

  try {
    const parsed = JSON.parse(trimmed) as T;
    if (res.ok) {
      return {
        ok: true,
        status: res.status,
        data: parsed,
        errorMessage: null,
        isHtmlError: false,
      };
    }

    const record = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
    const extracted =
      extractErrorMessage(record?.error) ||
      extractErrorMessage(record?.message) ||
      formatHttpFallbackError(res.status, statusText, false, fallbackMessage);

    return {
      ok: false,
      status: res.status,
      data: parsed,
      errorMessage: extracted,
      isHtmlError: false,
    };
  } catch {
    return {
      ok: false,
      status: res.status,
      data: null,
      errorMessage: formatHttpFallbackError(res.status, statusText, false, fallbackMessage),
      isHtmlError: false,
    };
  }
}