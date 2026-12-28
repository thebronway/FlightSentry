import { describe, expect, it } from 'vitest';
import {
  PERSISTENT_MIGRATION_TABLES,
  RENAMED_MIGRATION_TABLES,
  resolveLegacySourceTable,
} from '@/db/migration/shadowCopier';

describe('renamed migration tables', () => {
  it('copies inbox_emails from the old email_queue table when it is not on disk yet', () => {
    expect(resolveLegacySourceTable('inbox_emails', new Set(['flights', 'email_queue']))).toBe('email_queue');
  });

  it('prefers the table under its current name', () => {
    expect(resolveLegacySourceTable('inbox_emails', new Set(['inbox_emails', 'email_queue']))).toBe('inbox_emails');
    expect(resolveLegacySourceTable('flights', new Set(['flights']))).toBe('flights');
  });

  it('returns null when neither name exists', () => {
    expect(resolveLegacySourceTable('inbox_emails', new Set(['flights']))).toBeNull();
  });

  it('only renames tables that are migrated', () => {
    for (const [current, previous] of Object.entries(RENAMED_MIGRATION_TABLES)) {
      expect(PERSISTENT_MIGRATION_TABLES).toContain(current);
      expect(PERSISTENT_MIGRATION_TABLES).not.toContain(previous);
    }
  });
});
