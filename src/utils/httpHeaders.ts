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