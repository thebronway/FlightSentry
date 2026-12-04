import Database from 'better-sqlite3';
import { NextRequest } from 'next/server';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { initDb } from '@/db/init';

let testDb: InstanceType<typeof Database>;

vi.mock('@/db', () => ({
  default: new Proxy(
    {},
    {
      get(_target, prop: string | symbol) {
        const val = (testDb as any)[prop];
        return typeof val === 'function' ? val.bind(testDb) : val;
      },
    }
  ),
}));

import { apiKeysDb } from '@/db/apiKeys';
import { generateApiKeyMaterial, hasRequiredScope, isValidApiKeyFormat } from '@/services/auth/apiKeys';
import { requirePublicApiAuth } from '@/services/auth/apiGuard';

function makeRequest(headers: Record<string, string> = {}): NextRequest {
  return new NextRequest('http://localhost:4000/api/v1/flights', {
    method: 'GET',
    headers,
  });
}

describe('Public API (/api/v1/*) bearer auth, scopes & rate limits', () => {
  const originalRateLimit = process.env.API_RATE_LIMIT_PER_MIN;

  beforeEach(() => {
    testDb = new Database(':memory:');
    testDb.pragma('foreign_keys = ON');
    initDb(testDb);
    process.env.API_RATE_LIMIT_PER_MIN = '10';
  });

  afterEach(() => {
    testDb.close();
    if (originalRateLimit === undefined) {
      delete process.env.API_RATE_LIMIT_PER_MIN;
    } else {
      process.env.API_RATE_LIMIT_PER_MIN = originalRateLimit;
    }
  });

  it('rejects missing, malformed, revoked, and expired API keys with 401', async () => {
    const missing = await requirePublicApiAuth(makeRequest(), 'read');
    expect(missing.response?.status).toBe(401);

    const malformed = await requirePublicApiAuth(
      makeRequest({ Authorization: 'Bearer not-a-valid-key' }),
      'read'
    );
    expect(malformed.response?.status).toBe(401);

    const revokedMat = generateApiKeyMaterial();
    expect(isValidApiKeyFormat(revokedMat.rawKey)).toBe(true);
    const createdRevoked = apiKeysDb.create({
      name: 'Revoked Key',
      keyPrefix: revokedMat.keyPrefix,
      keyHash: revokedMat.keyHash,
      scopes: ['read'],
    });
    apiKeysDb.revoke(createdRevoked.id);

    const revokedRes = await requirePublicApiAuth(
      makeRequest({ Authorization: `Bearer ${revokedMat.rawKey}` }),
      'read'
    );
    expect(revokedRes.response?.status).toBe(401);

    const expiredMat = generateApiKeyMaterial();
    apiKeysDb.create({
      name: 'Expired Key',
      keyPrefix: expiredMat.keyPrefix,
      keyHash: expiredMat.keyHash,
      scopes: ['read'],
      expiresAt: new Date(Date.now() - 60_000).toISOString(),
    });

    const expiredRes = await requirePublicApiAuth(
      makeRequest({ 'X-API-Key': expiredMat.rawKey }),
      'read'
    );
    expect(expiredRes.response?.status).toBe(401);
  });

  it('enforces read < write < admin scope hierarchy', async () => {
    expect(hasRequiredScope(['read'], 'read')).toBe(true);
    expect(hasRequiredScope(['read'], 'write')).toBe(false);
    expect(hasRequiredScope(['write'], 'read')).toBe(true);
    expect(hasRequiredScope(['write'], 'admin')).toBe(false);
    expect(hasRequiredScope(['admin'], 'admin')).toBe(true);

    const readMat = generateApiKeyMaterial();
    apiKeysDb.create({
      name: 'Read Only',
      keyPrefix: readMat.keyPrefix,
      keyHash: readMat.keyHash,
      scopes: ['read'],
    });

    const okRead = await requirePublicApiAuth(
      makeRequest({ Authorization: `Bearer ${readMat.rawKey}` }),
      'read'
    );
    expect(okRead.response).toBeUndefined();
    expect(okRead.auth?.scopes).toEqual(['read']);

    const deniedWrite = await requirePublicApiAuth(
      makeRequest({ Authorization: `Bearer ${readMat.rawKey}` }),
      'write'
    );
    expect(deniedWrite.response?.status).toBe(403);

    const adminMat = generateApiKeyMaterial();
    apiKeysDb.create({
      name: 'Admin Key',
      keyPrefix: adminMat.keyPrefix,
      keyHash: adminMat.keyHash,
      scopes: ['admin'],
    });

    const okAdmin = await requirePublicApiAuth(
      makeRequest({ 'X-API-Key': adminMat.rawKey }),
      'admin'
    );
    expect(okAdmin.response).toBeUndefined();
  });

  it('enforces per-key sliding-window rate limits in SQLite and returns 429 when exceeded', async () => {
    const mat = generateApiKeyMaterial();
    apiKeysDb.create({
      name: 'Rate Limited Key',
      keyPrefix: mat.keyPrefix,
      keyHash: mat.keyHash,
      scopes: ['read'],
    });

    for (let i = 0; i < 10; i++) {
      const res = await requirePublicApiAuth(
        makeRequest({ Authorization: `Bearer ${mat.rawKey}` }),
        'read'
      );
      expect(res.response).toBeUndefined();
      if (!res.response) {
        expect(res.rateLimit.remaining).toBe(10 - (i + 1));
      }
    }

    const blocked = await requirePublicApiAuth(
      makeRequest({ Authorization: `Bearer ${mat.rawKey}` }),
      'read'
    );
    expect(blocked.response?.status).toBe(429);
    expect(blocked.response?.headers.get('Retry-After')).toBeTruthy();
    expect(blocked.response?.headers.get('X-RateLimit-Remaining')).toBe('0');
  });
});