import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireApiAuth } from '@/services/auth/apiGuard';
import { buildEventDedupeKey, isDuplicateEmailEvent } from '@/services/emailScanner/deduplicator';
import { correlateEventWithTrackedFlights, inspectEmailBuffer, parseEmailBuffer, reconcilePendingInboxEmailsForEvent } from '@/services/emailScanner/scannerService';
import { inboxEmailsDb } from '@/db/inboxEmails';
import { emailScanLogsDb } from '@/db/emailScanLogs';
import { flightDb } from '@/db/flights';
import { settingsDb } from '@/db/settings';
import { sendInboxEmailAlert } from '@/services/notifications';
import { extractIsoDatePrefix } from '@/utils/date';
import { serializeFlightLegs } from '@/utils/flightLegs';
import { InboxEmailItem } from '@/types';

export const dynamic = 'force-dynamic';

const importEmlRequestSchema = z.object({
  mode: z.enum(['preview', 'stage']),
  rawSource: z
    .string()
    .min(1, 'Email content is required')
    .max(2_097_152, 'Email file exceeds maximum allowed size of 2 MB'),
  fileName: z.string().trim().max(255).optional().nullable(),
});

const MAX_EML_REQUEST_BYTES = 2_621_440; // 2.5 MB JSON envelope guard for 2 MB .eml payload

export async function POST(req: NextRequest) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  const contentLength = parseInt(req.headers.get('content-length') || '0', 10);
  if (!Number.isNaN(contentLength) && contentLength > MAX_EML_REQUEST_BYTES) {
    return NextResponse.json(
      { error: 'Email file exceeds maximum allowed size of 2 MB' },
      { status: 413 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Malformed JSON request body.' }, { status: 400 });
  }

  const parsed = importEmlRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid .eml upload payload.' },
      { status: 400 }
    );
  }

  const { mode, rawSource, fileName } = parsed.data;
  const buffer = Buffer.from(rawSource, 'utf8');

  try {
    if (mode === 'preview') {
      const diagnostic = await inspectEmailBuffer(buffer);
      return NextResponse.json({
        fileName: fileName || null,
        diagnostic,
      });
    }

    const parsedEmail = await parseEmailBuffer(buffer, { recordRouteLookupLogs: true });
    const accountLabel = fileName ? `Manual Upload (${fileName})` : 'Manual .eml Upload';
    const fallbackId = parsedEmail.messageId || `manual:${Date.now()}`;
    const existingFlights = flightDb.getAll();
    const fallbackTxDate = extractIsoDatePrefix(parsedEmail.emailDate);

    if (parsedEmail.events.length === 0) {
      emailScanLogsDb.insert({
        accountId: null,
        accountLabel,
        messageId: parsedEmail.messageId,
        emailSubject: parsedEmail.subject,
        emailFrom: parsedEmail.fromAddress,
        outcome: 'skipped',
        reason: 'Manual .eml upload contained no actionable flight events',
        eventsCount: 0,
      });
      return NextResponse.json(
        { error: 'No actionable flight confirmation, schedule change, or cancellation found in this .eml file.' },
        { status: 400 }
      );
    }

    const addedItems: InboxEmailItem[] = [];
    let duplicateCount = 0;

    for (const rawEvent of parsedEmail.events) {
      const correlated = correlateEventWithTrackedFlights(rawEvent, existingFlights);
      if (!correlated) {
        continue;
      }
      const { event, matchedFlightId } = correlated;

      const dedupeKey = buildEventDedupeKey(event, fallbackId);
      if (isDuplicateEmailEvent(parsedEmail.messageId, dedupeKey)) {
        duplicateCount += 1;
        continue;
      }

      const { skipEnqueue } = reconcilePendingInboxEmailsForEvent(event.eventType, matchedFlightId);
      if (skipEnqueue) {
        continue;
      }

      const insertedId = inboxEmailsDb.enqueue({
        accountId: null,
        accountLabel,
        messageId: parsedEmail.messageId,
        emailSubject: parsedEmail.subject,
        emailFrom: parsedEmail.fromAddress,
        emailDate: parsedEmail.emailDate,
        eventType: event.eventType,
        dedupeKey,
        pnr: event.pnr ?? null,
        operatingPnr: event.operatingPnr ?? null,
        airline: event.airline ?? null,
        flightNumber: event.flightNumber ?? null,
        legs: serializeFlightLegs(event.legs),
        origin: event.origin ?? null,
        destination: event.destination ?? null,
        tripType: event.tripType === 'round_trip' && event.returnDate ? 'round_trip' : 'one_way',
        departureDate: event.departureDate ?? null,
        departureTime: event.departureTime ?? null,
        arrivalTime: event.arrivalTime ?? null,
        returnDate: event.returnDate ?? null,
        returnDepartureTime: event.returnDepartureTime ?? null,
        returnArrivalTime: event.returnArrivalTime ?? null,
        returnAirline: event.returnAirline ?? null,
        returnFlightNumber: event.returnFlightNumber ?? null,
        returnLegs: serializeFlightLegs(event.returnLegs),
        cabinClass: event.cabinClass ?? null,
        fareTier: event.fareTier ?? null,
        price: event.price ?? null,
        currency: event.currency ?? null,
        isPoints: event.isPoints ? 1 : 0,
        taxesAmount: event.taxesAmount ?? null,
        taxesCurrency: event.taxesCurrency ?? null,
        transactionDate: event.transactionDate ?? fallbackTxDate,
        matchedFlightId,
        confidence: event.confidence,
        parserSource: event.parserSource,
      });

      const queued = inboxEmailsDb.getById(insertedId);
      if (queued) {
        addedItems.push(queued);
      }
    }

    if (addedItems.length > 0) {
      emailScanLogsDb.insert({
        accountId: null,
        accountLabel,
        messageId: parsedEmail.messageId,
        emailSubject: parsedEmail.subject,
        emailFrom: parsedEmail.fromAddress,
        outcome: 'queued',
        reason: `Staged ${addedItems.length} event(s) from manual .eml upload`,
        eventsCount: addedItems.length,
      });

      const settings = settingsDb.get();
      await sendInboxEmailAlert(settings, addedItems);
    } else if (duplicateCount > 0) {
      emailScanLogsDb.insert({
        accountId: null,
        accountLabel,
        messageId: parsedEmail.messageId,
        emailSubject: parsedEmail.subject,
        emailFrom: parsedEmail.fromAddress,
        outcome: 'duplicate',
        reason: `Manual .eml upload skipped (${duplicateCount} duplicate event(s) already queued/applied)`,
        eventsCount: 0,
      });
    }

    return NextResponse.json({
      success: true,
      queuedCount: addedItems.length,
      duplicateCount,
      addedItems,
      pendingQueueCount: inboxEmailsDb.countPending(),
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || 'Failed to process uploaded .eml file.' },
      { status: 500 }
    );
  }
}