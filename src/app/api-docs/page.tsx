import packageInfo from '../../../package.json';
import ApiReferenceViewer from '@/components/apiDocs/ApiReferenceViewer';
import { deriveEndpointsFromOpenApiSpec } from '@/components/apiDocs/specToEndpoints';
import { requireServerAuth } from '@/services/auth/serverSession';
import { buildOpenApiSpec } from '@/services/publicApi/openApiSpec';

export const dynamic = 'force-dynamic';

export default function ApiDocsPage() {
  requireServerAuth('/api-docs');

  const spec = buildOpenApiSpec();
  const endpoints = deriveEndpointsFromOpenApiSpec(spec);

  return <ApiReferenceViewer specVersion={packageInfo.version} endpoints={endpoints} />;
}