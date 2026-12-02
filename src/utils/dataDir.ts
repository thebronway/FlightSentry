import fs from 'fs';
import path from 'path';

export function getDataDir(): string {
  const envDir = (process.env.DATA_DIR || '').trim();
  if (envDir) {
    return path.resolve(envDir);
  }
  return process.env.NODE_ENV === 'production'
    ? '/app/data'
    : path.join(process.cwd(), 'data');
}

export function getDataFilePath(filename: string): string {
  return path.join(getDataDir(), filename);
}

export function getDatabasePath(): string {
  const envDbPath = (process.env.DATABASE_PATH || '').trim();
  if (envDbPath) {
    return path.resolve(envDbPath);
  }
  return getDataFilePath('flightsentry.db');
}

export function ensureParentDir(filePath: string): void {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}