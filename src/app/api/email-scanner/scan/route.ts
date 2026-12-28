import { NextRequest, NextResponse } from 'next/server';
import { scanAllEnabledAccounts } from '@/services/emailScanner/scannerService';
import { inboxEmailsDb } from '@/db/inboxEmails';
import { settingsDb } from '@/db/settings';
import { sendInboxEmailAlert } from '@/services/notifications';
import { requireApiAuth } from '@/services/auth/apiGuard';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  try {
    const result = await scanAllEnabledAccounts('web');
    if (result.addedItems.length > 0) {
      const settings = settingsDb.get();
      await sendInboxEmailAlert(settings, result.addedItems);
    }
    return NextResponse.json(
      {
        ...result,
        pendingQueueCount: inboxEmailsDb.countPending(),
      },
      {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
        },
      }
    );
  } catch (error: any) {
    console.error('Manual IMAP scan error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to execute IMAP email scan' },
      { status: 500 }
    );
  }
}