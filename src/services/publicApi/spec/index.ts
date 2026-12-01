import packageInfo from '../../../../package.json';
import { OpenApiDocument } from './types';
import { commonResponses, commonSchemas, commonSecuritySchemes } from './schemas/common';
import { flightSchemas } from './schemas/flights';
import { systemSchemas } from './schemas/system';
import { flightPaths } from './paths/flights';
import { flightActionPaths } from './paths/flightActions';
import { emailQueuePaths } from './paths/emailQueue';
import { systemPaths } from './paths/system';

export type { OpenApiDocument } from './types';

export function buildOpenApiSpec(serverUrl = 'http://localhost:4000'): OpenApiDocument {
  const cleanServerUrl = serverUrl.replace(/\/+$/, '');

  return {
    openapi: '3.1.0',
    info: {
      title: 'FlightSentry Public API',
      version: packageInfo.version,
      description:
        'Versioned REST API for querying tracked flights, logging fares, triggering live price checks, managing the email review queue, and inspecting system telemetry. Authenticate every /api/v1/* request with an API key created in Settings -> Security via `Authorization: Bearer fss_live_...` or `X-API-Key`.',
    },
    servers: [
      {
        url: cleanServerUrl,
        description: 'Current FlightSentry Instance',
      },
    ],
    security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
    tags: [
      {
        name: 'Flights',
        description: 'Create, list, inspect, update, and delete tracked routes and flights.',
      },
      {
        name: 'Flight Actions',
        description: 'Trigger live price checks, log manual history, convert to Booked, rebook, and run maintenance tasks.',
      },
      {
        name: 'Email Queue',
        description: 'Inspect and approve or deny parsed airline booking, schedule change, and cancellation emails.',
      },
      {
        name: 'System',
        description: 'Instance status, provider quota telemetry, and machine-readable OpenAPI schema.',
      },
    ],
    paths: {
      ...flightPaths,
      ...flightActionPaths,
      ...emailQueuePaths,
      ...systemPaths,
    },
    components: {
      securitySchemes: commonSecuritySchemes,
      responses: commonResponses,
      schemas: {
        ...commonSchemas,
        ...flightSchemas,
        ...systemSchemas,
      },
    },
  };
}