import { ApiKeyScope } from '@/types';
import { OpenApiDocument } from '@/services/publicApi/spec';
import { ApiEndpointDoc, ApiEndpointField, ApiEndpointParameter, HttpMethod } from './types';

const SUPPORTED_METHODS: HttpMethod[] = ['GET', 'POST', 'PATCH', 'DELETE'];

const VALID_TAGS = new Set<ApiEndpointDoc['tag']>([
  'Flights',
  'Flight Actions',
  'Inbox Emails',
  'Schedule Changes',
  'System',
]);

function formatSchemaType(schema: Record<string, any> | undefined): string {
  if (!schema) return 'any';
  if (Array.isArray(schema.enum)) {
    return schema.enum.map((v: unknown) => JSON.stringify(v)).join(' | ');
  }
  if (Array.isArray(schema.type)) {
    return schema.type.join(' | ');
  }
  if (schema.format === 'date') return 'YYYY-MM-DD';
  if (schema.format === 'date-time') return 'ISO-8601';
  if (schema.type === 'array') return 'array';
  return typeof schema.type === 'string' ? schema.type : 'object';
}

function resolveRef(doc: OpenApiDocument, ref: string): Record<string, any> | null {
  if (!ref.startsWith('#/components/')) return null;
  const parts = ref.slice('#/components/'.length).split('/');
  if (parts.length !== 2) return null;
  const [section, name] = parts;
  const bucket = (doc.components as Record<string, Record<string, any>>)[section];
  return bucket?.[name] ?? null;
}

function extractBodyFields(
  doc: OpenApiDocument,
  requestBody: Record<string, any> | undefined
): ApiEndpointField[] | undefined {
  const jsonContent = requestBody?.content?.['application/json'];
  if (!jsonContent?.schema) return undefined;

  const rawSchema = jsonContent.schema.$ref
    ? resolveRef(doc, jsonContent.schema.$ref)
    : jsonContent.schema;

  if (!rawSchema?.properties || typeof rawSchema.properties !== 'object') {
    return undefined;
  }

  const requiredSet = new Set<string>(
    Array.isArray(rawSchema.required) ? rawSchema.required : []
  );

  return Object.entries(rawSchema.properties).map(([name, propSchema]: [string, any]) => ({
    name,
    type: formatSchemaType(propSchema),
    required: requiredSet.has(name),
    description: typeof propSchema?.description === 'string' ? propSchema.description : '',
  }));
}

function extractExampleBody(
  method: HttpMethod,
  requestBody: Record<string, any> | undefined
): string | undefined {
  const example = requestBody?.content?.['application/json']?.example;
  if (example !== undefined) {
    return JSON.stringify(example, null, 2);
  }
  if (method === 'POST' || method === 'PATCH') {
    return '{}';
  }
  return undefined;
}

export function deriveEndpointsFromOpenApiSpec(doc: OpenApiDocument): ApiEndpointDoc[] {
  const endpoints: ApiEndpointDoc[] = [];

  for (const [pathKey, pathItem] of Object.entries(doc.paths)) {
    if (!pathItem || typeof pathItem !== 'object') continue;

    for (const method of SUPPORTED_METHODS) {
      const op = pathItem[method.toLowerCase()];
      if (!op || typeof op !== 'object') continue;

      const rawTag = Array.isArray(op.tags) ? op.tags[0] : 'System';
      const tag: ApiEndpointDoc['tag'] = VALID_TAGS.has(rawTag) ? rawTag : 'System';

      const rawScope = op['x-required-scope'];
      const requiredScope: ApiKeyScope =
        rawScope === 'admin' || rawScope === 'write' || rawScope === 'read'
          ? rawScope
          : 'read';

      const parameters: ApiEndpointParameter[] = Array.isArray(op.parameters)
        ? op.parameters
            .filter((p: any) => p && (p.in === 'path' || p.in === 'query'))
            .map((p: any) => {
              const schema = p.schema || {};
              const enumValues = Array.isArray(schema.enum)
                ? schema.enum.map((v: unknown) => String(v))
                : schema.type === 'boolean'
                ? ['true', 'false']
                : undefined;
              const defaultVal =
                schema.default !== undefined
                  ? String(schema.default)
                  : schema.example !== undefined && p.in === 'path'
                  ? String(schema.example)
                  : undefined;

              return {
                name: String(p.name || ''),
                in: p.in as 'path' | 'query',
                required: Boolean(p.required),
                type: typeof schema.type === 'string' ? schema.type : 'string',
                description: typeof p.description === 'string' ? p.description : '',
                ...(defaultVal !== undefined ? { defaultValue: defaultVal } : {}),
                ...(enumValues ? { enumValues } : {}),
              };
            })
        : [];

      const responseCodes: Array<{ status: number; description: string }> = [];
      if (op.responses && typeof op.responses === 'object') {
        for (const [statusStr, rawResp] of Object.entries(op.responses)) {
          const status = parseInt(statusStr, 10);
          if (Number.isNaN(status)) continue;
          const respObj =
            rawResp && typeof rawResp === 'object' && '$ref' in rawResp
              ? resolveRef(doc, String((rawResp as { $ref: string }).$ref))
              : (rawResp as Record<string, any>);
          responseCodes.push({
            status,
            description:
              typeof respObj?.description === 'string'
                ? respObj.description.replace(/\.$/, '')
                : `HTTP ${status}`,
          });
        }
      }

      const bodyFields = extractBodyFields(doc, op.requestBody);
      const exampleBody = extractExampleBody(method, op.requestBody);

      endpoints.push({
        id: `${method.toLowerCase()}-${pathKey.replace(/[^a-z0-9]+/gi, '-')}`,
        tag,
        method,
        path: pathKey,
        summary: typeof op.summary === 'string' ? op.summary : pathKey,
        description: typeof op.description === 'string' ? op.description : '',
        requiredScope,
        parameters,
        ...(bodyFields && bodyFields.length > 0 ? { bodyFields } : {}),
        ...(exampleBody !== undefined ? { exampleBody } : {}),
        responseCodes,
      });
    }
  }

  return endpoints;
}