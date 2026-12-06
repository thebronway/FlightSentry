export const NO_STORE_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
};

export const SEARCH_TOKEN_HEADER = 'X-Search-Token';
const SEARCH_TOKEN_REGEX = /^[a-zA-Z0-9_-]{8,80}$/;

/**
 * Validates an optional client-supplied search correlation token header.
 */
export function parseSearchTokenHeader(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  return SEARCH_TOKEN_REGEX.test(trimmed) ? trimmed : null;
}

/**
 * Strictly parses a positive base-10 integer path parameter (digits only, > 0, safe integer).
 * Returns `null` for non-numeric, zero, negative, or trailing-garbage inputs (e.g. "12abc").
 */
export function parsePositiveIntParam(raw?: string | null): number | null {
  if (!raw || !/^\d+$/.test(raw)) return null;
  const parsed = parseInt(raw, 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Extracts a safe download filename from an HTTP `Content-Disposition` header,
 * supporting RFC 5987 (`filename*=UTF-8''...`), quoted (`filename="..."`), and
 * unquoted (`filename=...`) forms while stripping any path separators.
 */
export function parseContentDispositionFilename(disposition?: string | null): string | null {
  if (!disposition || typeof disposition !== 'string') return null;

  let rawName: string | null = null;

  // 1. RFC 5987 extended parameter: filename*=UTF-8''encoded-name
  const extMatch = disposition.match(/filename\*\s*=\s*(?:UTF-8''|[^']*''?)([^;\r\n]+)/i);
  if (extMatch && extMatch[1]) {
    const token = extMatch[1].trim().replace(/^"(.*)"$/, '$1');
    try {
      rawName = decodeURIComponent(token);
    } catch {
      rawName = token;
    }
  }

  // 2. Standard quoted or unquoted filename parameter
  if (!rawName) {
    const stdMatch = disposition.match(/filename\s*=\s*(?:"([^"\r\n]+)"|([^;\s\r\n]+))/i);
    if (stdMatch) {
      rawName = (stdMatch[1] || stdMatch[2] || '').trim();
    }
  }

  if (!rawName) return null;

  // Strip directory components and control characters
  const baseName = rawName.replace(/^.*[\\/]/, '').replace(/[\x00-\x1f\x7f]/g, '').trim();
  return baseName.length > 0 ? baseName : null;
}