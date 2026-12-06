import fs from 'fs';
import { NextRequest, NextResponse } from 'next/server';
import { requireApiAuth } from '@/services/auth/apiGuard';
import { createSqliteSnapshotFile } from '@/services/backup';
import { NO_STORE_HEADERS } from '@/utils/httpHeaders';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  let cleanup: (() => void) | null = null;
  try {
    const snapshot = createSqliteSnapshotFile();
    cleanup = snapshot.cleanup;

    const fileBuffer = fs.readFileSync(snapshot.filePath);
    const dateStamp = new Date().toISOString().slice(0, 10);
    const fileName = `flightsentry-snapshot-${dateStamp}.db`;

    return new NextResponse(fileBuffer, {
      status: 200,
      headers: {
        ...NO_STORE_HEADERS,
        'Content-Type': 'application/vnd.sqlite3',
        'Content-Disposition': `attachment; filename="${fileName}"`,
        'Content-Length': String(fileBuffer.byteLength),
      },
    });
  } catch (error: any) {
    console.error('[Backup API] SQLite snapshot failed:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to generate SQLite snapshot' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  } finally {
    if (cleanup) cleanup();
  }
}