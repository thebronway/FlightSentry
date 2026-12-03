import { NextResponse } from 'next/server';
import db from '@/db';
import packageInfo from '../../../../package.json';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
};

export async function GET() {
  try {
    const row = db.prepare('SELECT 1 AS ok').get() as { ok: number } | undefined;
    if (!row || row.ok !== 1) {
      return NextResponse.json(
        { status: 'error' },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        status: 'ok',
        version: packageInfo.version,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { status: 'error' },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }
}