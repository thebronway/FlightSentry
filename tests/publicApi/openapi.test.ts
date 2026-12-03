import fs from 'fs';
import path from 'path';
import { describe, it, expect } from 'vitest';
import packageInfo from '../../package.json';
import { buildOpenApiSpec } from '@/services/publicApi/spec';

describe('exported docs/openapi.json', () => {
  const openApiPath = path.resolve(process.cwd(), 'docs', 'openapi.json');

  it('parses as valid JSON with no Git merge conflict markers', () => {
    const raw = fs.readFileSync(openApiPath, 'utf8');

    expect(raw).not.toMatch(/^<{7}|^={7}|^>{7}/m);
    expect(() => JSON.parse(raw)).not.toThrow();
  });

  it('matches package.json version and buildOpenApiSpec()', () => {
    const raw = fs.readFileSync(openApiPath, 'utf8');
    const parsed = JSON.parse(raw);

    expect(parsed.openapi).toBe('3.1.0');
    expect(parsed.info?.version).toBe(packageInfo.version);
    expect(parsed).toEqual(buildOpenApiSpec('http://localhost:4000'));
  });
});