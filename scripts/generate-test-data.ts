import fs from 'fs';
import path from 'path';
import { formatDateKeyInTimezone } from '../src/utils/date';
import { buildTestData } from './test-data/buildTestData';

const now = new Date();
const timezone = process.env.TZ || 'UTC';
const outputDir = path.resolve(process.cwd(), 'data-dev', 'test-data');
const outputFile = path.join(outputDir, `flightsentry-TEST-DATA-${formatDateKeyInTimezone(now, timezone)}.json`);

const payload = buildTestData(now, timezone);
fs.mkdirSync(outputDir, { recursive: true });
fs.writeFileSync(outputFile, `${JSON.stringify(payload)}\n`, 'utf8');

const sizeMb = (fs.statSync(outputFile).size / 1024 / 1024).toFixed(1);
console.log(
  `[test-data] Wrote ${payload.flights?.length} flights and ${payload.priceHistory?.length} price checks (${sizeMb} MB) to ${path.relative(process.cwd(), outputFile)}`
);
console.log('[test-data] Restoring this file replaces every flight in the instance. Use it on development only.');
