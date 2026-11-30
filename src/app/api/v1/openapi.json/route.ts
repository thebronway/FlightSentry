import { NextRequest } from 'next/server';
import { requirePublicApiAuth } from '@/services/auth/apiGuard';
import { getTrustedRequestHost, getTrustedRequestProto } from '@/services/auth/proxyHeaders';
import { publicApiJson } from '@/services/publicApi/response';
import { buildOpenApiSpec } from '@/services/publicApi/openApiSpec';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const authCheck = await requirePublicApiAuth(req, 'read');
  if (authCheck.response) return authCheck.response;

  const proto = getTrustedRequestProto(req.headers, req.nextUrl.protocol) || 'http';
  const host = getTrustedRequestHost(req.headers, req.nextUrl.host || '');

  const baseUrl = host ? `${proto}://${host}` : req.nextUrl.origin;

  const spec = buildOpenApiSpec(baseUrl);
  return authCheck.finish(
    publicApiJson(spec, { rateLimit: authCheck.rateLimit })
  );
}