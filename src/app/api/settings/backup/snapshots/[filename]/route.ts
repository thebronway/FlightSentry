import fs from 'fs';
import { NextRequest, NextResponse } from 'next/server';
import { requireApiAuth } from '@/services/auth/apiGuard';
import { deleteAutoSnapshot, isValidAutoSnapshotFilename, listAutoSnapshots, resolveAutoSnapshotFilePath } from '@/services/backup';
import { NO_STORE_HEADERS } from '@/utils/httpHeaders';

export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  { params }: { params: { filename: string } }
) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  const rawName = decodeURIComponent(params.filename || '').trim();
  if (!isValidAutoSnapshotFilename(rawName)) {
    return NextResponse.json(
      { error: 'Invalid snapshot filename' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const filePath = resolveAutoSnapshotFilePath(rawName);
    if (!fs.existsSync(filePath)) {
      return NextResponse.json(
        { error: 'Snapshot file not found' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const stat = fs.lstatSync(filePath);
    if (!stat.isFile() || stat.isSymbolicLink()) {
      return NextResponse.json(
        { error: 'Invalid snapshot file' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const fileBuffer = fs.readFileSync(filePath);
    return new NextResponse(fileBuffer, {
      status: 200,
      headers: {
        ...NO_STORE_HEADERS,
        'Content-Type': 'application/vnd.sqlite3',
        'Content-Disposition': `attachment; filename="${rawName}"`,
        'Content-Length': String(fileBuffer.byteLength),
      },
    });
  } catch (error: any) {
    console.error('[Backup Snapshots API] Download failed:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to download snapshot' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: { filename: string } }
) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  const rawName = decodeURIComponent(params.filename || '').trim();
  if (!isValidAutoSnapshotFilename(rawName)) {
    return NextResponse.json(
      { error: 'Invalid snapshot filename' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const deleted = deleteAutoSnapshot(rawName);
    if (!deleted) {
      return NextResponse.json(
        { error: 'Snapshot file not found' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        success: true,
        deletedFileName: rawName,
        snapshots: listAutoSnapshots(),
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error: any) {
    console.error('[Backup Snapshots API] Delete failed:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to delete snapshot' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}