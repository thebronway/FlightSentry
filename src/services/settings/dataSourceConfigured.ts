import { initDb } from '@/db/init';
import { settingsDb } from '@/db/settings';
import { getDataSourceStatus } from '@/utils/dataSourceStatus';

/** Falls back to true so a read error keeps the normal Settings landing tab. */
export function hasConfiguredDataSource(): boolean {
  try {
    initDb();
    return getDataSourceStatus(settingsDb.get()).configured;
  } catch {
    return true;
  }
}
