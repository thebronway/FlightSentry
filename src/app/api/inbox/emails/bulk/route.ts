import { NextRequest, NextResponse } from 'next/server';
import { inboxEmailBulkSchema } from '@/utils/validation';
import { requireApiAuth } from '@/services/auth/apiGuard';
import { applyBulkInboxEmailsWithChanges, countInbox, denyInboxEmailWithChange } from '@/services/inbox';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  try {
    const body = await req.json().catch(() => ({}));
    const parsed = inboxEmailBulkSchema.safeParse(body);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message || 'Invalid bulk Inbox request';
      return NextResponse.json({ error: msg }, { status: 400 });
    }

    const { action, ids } = parsed.data;
    const uniqueIds = Array.from(new Set(ids));

    if (action === 'deny') {
      for (const id of uniqueIds) {
        try {
          denyInboxEmailWithChange(id);
        } catch {
          // Already handled or removed; denying the rest still goes ahead.
        }
      }
      return NextResponse.json({
        success: true,
        deniedCount: uniqueIds.length,
        counts: countInbox(),
      });
    }

    const result = applyBulkInboxEmailsWithChanges(uniqueIds);
    return NextResponse.json({
      success: true,
      appliedCount: result.applied.length,
      applied: result.applied,
      failed: result.failed,
      counts: countInbox(),
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || 'Bulk Inbox action failed' },
      { status: 400 }
    );
  }
}