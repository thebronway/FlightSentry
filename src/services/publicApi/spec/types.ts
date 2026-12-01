export interface OpenApiDocument {
  openapi: '3.1.0';
  info: {
    title: string;
    version: string;
    description: string;
  };
  servers: Array<{ url: string; description: string }>;
  security: Array<Record<string, string[]>>;
  tags: Array<{ name: string; description: string }>;
  paths: Record<string, Record<string, any>>;
  components: {
    securitySchemes: Record<string, any>;
    responses: Record<string, any>;
    schemas: Record<string, any>;
  };
}