import { describe, it, expect } from 'vitest';
import { readJsonResponse } from '@/utils/httpResponse';

describe('readJsonResponse', () => {
  it('parses valid JSON success responses cleanly', async () => {
    const res = new Response(JSON.stringify({ success: true, id: 42 }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });

    const parsed = await readJsonResponse<{ success: boolean; id: number }>(res);
    expect(parsed).toEqual({
      ok: true,
      status: 200,
      data: { success: true, id: 42 },
      errorMessage: null,
      isHtmlError: false,
    });
  });

  it('extracts structured JSON error messages on 4xx/5xx responses', async () => {
    const res = new Response(JSON.stringify({ error: 'Paid fare must be greater than 0.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });

    const parsed = await readJsonResponse(res, 'Fallback');
    expect(parsed.ok).toBe(false);
    expect(parsed.isHtmlError).toBe(false);
    expect(parsed.errorMessage).toBe('Paid fare must be greater than 0.');
  });

  it('translates HTML 502/503/504 reverse-proxy error pages into clean gateway messages', async () => {
    const html504 = new Response('<!DOCTYPE html><html><body><h1>504 Gateway Time-out</h1></body></html>', {
      status: 504,
      statusText: 'Gateway Timeout',
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    });

    const parsed504 = await readJsonResponse(html504, 'Unable to apply');
    expect(parsed504.ok).toBe(false);
    expect(parsed504.isHtmlError).toBe(true);
    expect(parsed504.errorMessage).toBe(
      'Server gateway error (HTTP 504: Gateway Timeout). Please retry in a moment.'
    );

    const html502NoHeader = new Response('<html><body>502 Bad Gateway</body></html>', {
      status: 502,
    });
    const parsed502 = await readJsonResponse(html502NoHeader);
    expect(parsed502.ok).toBe(false);
    expect(parsed502.isHtmlError).toBe(true);
    expect(parsed502.errorMessage).toBe(
      'Server gateway error (HTTP 502: Bad Gateway). Please retry in a moment.'
    );
  });

  it('handles non-JSON plain text errors without throwing syntax errors', async () => {
    const res = new Response('Upstream proxy failure', {
      status: 500,
      statusText: 'Internal Server Error',
      headers: { 'Content-Type': 'text/plain' },
    });

    const parsed = await readJsonResponse(res, 'Failed to save');
    expect(parsed.ok).toBe(false);
    expect(parsed.isHtmlError).toBe(false);
    expect(parsed.errorMessage).toBe('Failed to save (HTTP 500 Internal Server Error)');
  });
});