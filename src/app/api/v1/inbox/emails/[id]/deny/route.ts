import { NextRequest } from 'next/server';
import { inboxEmailsDb } from '@/db/inboxEmails';
import { requirePublicApiAuth } from '@/services/auth/apiGuard';
import { badRequestError, internalServerError, notFoundError, publicApiJson } from '@/services/publicApi/response';
import { parsePositiveIntParam } from '@/utils/httpHeaders';
import { countInbox, denyInboxEmailWithChange } from '@/services/inbox';

export const dynamic = 'force-dynamic';

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const authCheck = await requirePublicApiAuth(req, 'write');
  if (authCheck.response) return authCheck.response;

  try {
    const id = parsePositiveIntParam(params.id);
    if (!id) {
      return authCheck.finish(
        badRequestError(
          'Invalid Inbox email ID.',
          undefined,
          authCheck.rateLimit
        )
      );
    }

    const existing = inboxEmailsDb.getById(id);
    if (!existing) {
      return authCheck.finish(
        notFoundError('Inbox email not found.', authCheck.rateLimit)
      );
    }

    if (existing.status !== 'pending') {
      return authCheck.finish(
        badRequestError(
          `This Inbox email has already been ${existing.status}.`,
          undefined,
          authCheck.rateLimit
        )
      );
    }

    const { closedScheduleChangeIds } = denyInboxEmailWithChange(id);

    return authCheck.finish(
      publicApiJson(
        {
          denied: true,
          id,
          closedScheduleChangeIds,
          counts: countInbox(),
        },
        { rateLimit: authCheck.rateLimit }
      )
    );
  } catch (error) {
    console.error(
      '[PublicAPI] POST /api/v1/inbox/emails/[id]/deny failed:',
      error
    );
    return authCheck.finish(
      internalServerError(
        'Failed to deny this Inbox email.',
        authCheck.rateLimit
      )
    );
  }
}