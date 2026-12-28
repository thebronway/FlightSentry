import { NextRequest, NextResponse } from 'next/server';
import { inboxEmailsDb } from '@/db/inboxEmails';
import { requireApiAuth } from '@/services/auth/apiGuard';
import { parsePositiveIntParam } from '@/utils/httpHeaders';
import { countInbox, denyInboxEmailWithChange } from '@/services/inbox';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  try {
    const id = parsePositiveIntParam(params.id);
    if (!id) {
      return NextResponse.json({ error: 'Invalid Inbox email ID' }, { status: 400 });
    }

    const existing = inboxEmailsDb.getById(id);
    if (!existing) {
      return NextResponse.json({ error: 'Inbox email not found' }, { status: 404 });
    }

    const { closedScheduleChangeIds } = denyInboxEmailWithChange(id);
    return NextResponse.json({
      success: true,
      closedScheduleChangeIds,
      counts: countInbox(),
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || 'Failed to dismiss this Inbox email' },
      { status: 400 }
    );
  }
}