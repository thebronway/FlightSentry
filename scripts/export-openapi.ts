import fs from 'fs';
import path from 'path';
import { buildOpenApiSpec } from '../src/services/publicApi/openApiSpec';

const outputDir = path.resolve(process.cwd(), 'docs');
const outputFile = path.join(outputDir, 'openapi.json');

fs.mkdirSync(outputDir, { recursive: true });

const spec = buildOpenApiSpec('http://localhost:4000');
const formattedJson = `${JSON.stringify(spec, null, 2)}\n`;

fs.writeFileSync(outputFile, formattedJson, 'utf8');
console.log(
  `[openapi:export] Wrote OpenAPI ${spec.openapi} spec (v${spec.info.version}) to ${path.relative(
    process.cwd(),
    outputFile
  )}`
);