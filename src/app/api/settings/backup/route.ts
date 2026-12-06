import { NextRequest, NextResponse } from 'next/server';
import { settingsDb } from '@/db/settings';
import { requireApiAuth } from '@/services/auth/apiGuard';
import { sanitizeSettingsForClient } from '@/services/settings/secretMasking';
import { exportBackupJson, importBackupJson } from '@/services/backup';
import { NO_STORE_HEADERS } from '@/utils/httpHeaders';

export const dynamic = 'force-dynamic';

const MAX_BACKUP_BYTES = 10 * 1024 * 1024; // 10 MB JSON import cap

function parseBoolParam(raw: string | null, fallback: boolean): boolean {
  if (raw === null) return fallback;
  const normalized = raw.trim().toLowerCase();
  if (normalized === '1' || normalized === 'true') return true;
  if (normalized === '0' || normalized === 'false') return false;
  return fallback;
}

export async function GET(req: NextRequest) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  try {
    const { searchParams } = new URL(req.url);
    const scopes = {
      settings: parseBoolParam(searchParams.get('settings'), true),
      secrets: parseBoolParam(searchParams.get('secrets'), true),
      flights: parseBoolParam(searchParams.get('flights'), true),
    };

    if (!scopes.settings && !scopes.secrets && !scopes.flights) {
      return NextResponse.json(
        { error: 'Select at least one backup scope to export.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const payload = exportBackupJson(scopes);
    const dateStamp = new Date().toISOString().slice(0, 10);
    const fileName = `flightsentry-backup-${dateStamp}.json`;
    const jsonBody = `${JSON.stringify(payload, null, 2)}\n`;

    return new NextResponse(jsonBody, {
      status: 200,
      headers: {
        ...NO_STORE_HEADERS,
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="${fileName}"`,
      },
    });
  } catch (error: any) {
    console.error('[Backup API] Export failed:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to generate JSON backup' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(req: NextRequest) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  const contentLength = parseInt(req.headers.get('content-length') || '0', 10);
  if (!Number.isNaN(contentLength) && contentLength > MAX_BACKUP_BYTES) {
    return NextResponse.json(
      { error: 'Backup file exceeds the maximum allowed size of 10 MB.' },
      { status: 413, headers: NO_STORE_HEADERS }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON file. Please upload a valid FlightSentry backup (.json).' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const summary = importBackupJson(body);
    const updatedSettings = sanitizeSettingsForClient(settingsDb.get());

    return NextResponse.json(
      {
        success: true,
        summary,
        settings: updatedSettings,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error: any) {
    console.error('[Backup API] Import failed:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to import backup file' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }
}