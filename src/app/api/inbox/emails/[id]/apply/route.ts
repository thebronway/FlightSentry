import { NextRequest, NextResponse } from 'next/server';
import { inboxEmailEditSchema } from '@/utils/validation';
import { inboxEmailsDb } from '@/db/inboxEmails';
import { requireApiAuth } from '@/services/auth/apiGuard';
import { parsePositiveIntParam } from '@/utils/httpHeaders';
import { applyInboxEmailWithChange, countInbox } from '@/services/inbox';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  try {
    const id = parsePositiveIntParam(params.id);
    if (!id) {
      return NextResponse.json({ error: 'Invalid Inbox email ID' }, { status: 400 });
    }
    if (!inboxEmailsDb.getById(id)) {
      return NextResponse.json({ error: 'Inbox email not found' }, { status: 404 });
    }

    const body = await req.json().catch(() => ({}));
    const hasOverrides = body && typeof body === 'object' && Object.keys(body).length > 0;

    let sanitizedOverrides: Record<string, any> | undefined;
    if (hasOverrides) {
      const parsed = inboxEmailEditSchema.safeParse(body);
      if (!parsed.success) {
        const msg = parsed.error.issues[0]?.message || 'Invalid flight details';
        return NextResponse.json({ error: msg }, { status: 400 });
      }
      sanitizedOverrides = Object.fromEntries(
        Object.entries(parsed.data).map(([k, v]) => [k, v === '' ? null : v])
      );
    }

    const result = applyInboxEmailWithChange(id, sanitizedOverrides);
    return NextResponse.json({
      success: true,
      result,
      counts: countInbox(),
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || 'Failed to apply this Inbox email' },
      { status: 400 }
    );
  }
}