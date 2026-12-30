import crypto from 'crypto';
import { EmailCandidateLegDiagnostic, EmailClassificationTrace, EmailParseDiagnosticResult, EmailParserSource, InboxEmailItem, ImapAccount, ParsedFlightEmailEvent } from '../../types';
import { imapAccountsDb } from '../../db/imapAccounts';
import { inboxEmailsDb } from '../../db/inboxEmails';
import { emailScanLogsDb } from '../../db/emailScanLogs';
import { flightDb } from '../../db/flights';
import { settingsDb } from '../../db/settings';
import { logsDb } from '../../db/logs';
import { lookupFlightRoute } from '../providers/flightLookup';
import { decryptSecret } from '../crypto';
import { fetchNewMessages } from './imapClient';
import { extractSchemaOrgFlightEvents } from './schemaOrgParser';
import { extractIcsFlightEvents } from './icsParser';
import { extractHeuristicFlightEvents } from './heuristicParser';
import { parseConfiguredPointsCurrencies } from './pointsMatcher';
import { buildEventDedupeKey, isDuplicateEmailEvent } from './deduplicator';
import { extractIsoDatePrefix } from '../../utils/date';
import { serializeFlightLegs } from '../../utils/flightLegs';
import { classifyEmailEventWithTrace, detectCarrierFromDomain, detectCarrierFromText, isKnownTravelSender, resolveSenderDomain } from './parser/identityExtractor';
import { classifyStructuredTierWithTrace } from './parser/eventClassifier';
import { validateRequiredFlightFields } from './parser/aviationValidator';
import { extractItineraryWindow, extractPaymentWindow, preprocessEmailContent } from './parser/textPreprocessor';
import { isFlightSentrySelfEmail, unwrapEmailEnvelope } from './envelopeUnwrapper';
import { coalesceConnectingEmailEvents } from './connectingCoalescer';
import { correlateEventWithTrackedFlights, findMatchingFlightId, pairRoundTripEmailEvents, reconcilePendingInboxEmailsForEvent } from './eventCorrelator';

export { coalesceConnectingEmailEvents, correlateEventWithTrackedFlights, findMatchingFlightId, pairRoundTripEmailEvents, reconcilePendingInboxEmailsForEvent };

export interface AccountScanResult {
  accountId: number;
  accountLabel: string;
  messagesFetched: number;
  eventsAdded: number;
  addedItems: InboxEmailItem[];
  baselineReset: boolean;
  skippedLocked?: boolean;
  error?: string;
}

export interface BatchScanResult {
  scannedAccounts: number;
  totalMessagesFetched: number;
  totalEventsAdded: number;
  addedItems: InboxEmailItem[];
  accountResults: AccountScanResult[];
}

export async function parseEmailBuffer(
  rawSource: Buffer,
  options?: { recordRouteLookupLogs?: boolean }
): Promise<{
  messageId: string | null;
  subject: string | null;
  fromAddress: string | null;
  emailDate: string | null;
  unwrappedRfc822: boolean;
  icsAttachmentsCount: number;
  events: ParsedFlightEmailEvent[];
}> {
  const envelope = await unwrapEmailEnvelope(rawSource);
  const {
    messageId,
    subject,
    fromAddress,
    emailDate,
    htmlBody,
    textBody,
    icsPayloads,
    unwrappedRfc822,
  } = envelope;

  const settings = settingsDb.get();
  if (isFlightSentrySelfEmail(fromAddress, subject, settings?.smtpFrom)) {
    return {
      messageId,
      subject,
      fromAddress,
      emailDate,
      unwrappedRfc822,
      icsAttachmentsCount: icsPayloads.length,
      events: [],
    };
  }

  const configuredPointsCurrencies = parseConfiguredPointsCurrencies(settings?.pointsCurrencies);
  const fallbackTxDate = extractIsoDatePrefix(emailDate);

  let events = extractSchemaOrgFlightEvents(
    htmlBody,
    subject || '',
    textBody,
    configuredPointsCurrencies,
    emailDate,
    fromAddress
  );

  if (events.length === 0 && icsPayloads.length > 0) {
    events = extractIcsFlightEvents(icsPayloads, subject || '', textBody, emailDate);
  }

  if (events.length === 0) {
    events = extractHeuristicFlightEvents({
      fromAddress,
      subject,
      emailDate,
      textBody,
      htmlBody,
      configuredPointsCurrencies,
    });
  }

  for (const ev of events) {
    if (!ev.transactionDate && fallbackTxDate) {
      ev.transactionDate = fallbackTxDate;
    }
  }

  const recordLogs = options?.recordRouteLookupLogs !== false;
  for (const ev of events) {
    if ((!ev.origin || !ev.destination) && ev.airline && ev.flightNumber) {
      const lookupStart = Date.now();
      try {
        const lookup = await lookupFlightRoute(ev.airline, ev.flightNumber, ev.departureDate);
        const durationMs = Date.now() - lookupStart;
        const candidates = lookup.routes || [];

        let resolvedCandidate =
          lookup.success && candidates.length === 1 ? candidates[0] : null;
        if (!resolvedCandidate && lookup.success && candidates.length > 1) {
          const matchingByKnownEndpoint = candidates.filter(
            (c) =>
              (ev.origin && c.origin === ev.origin) ||
              (ev.destination && c.destination === ev.destination)
          );
          if (matchingByKnownEndpoint.length === 1) {
            resolvedCandidate = matchingByKnownEndpoint[0];
          }
        }
        if (resolvedCandidate) {
          ev.origin = resolvedCandidate.origin;
          ev.destination = resolvedCandidate.destination;
        }

        if (recordLogs) {
          try {
            logsDb.insert({
              provider: 'flight-route-lookup',
              route:
                lookup.success && candidates.length === 1
                  ? `${candidates[0].origin} → ${candidates[0].destination}`
                  : null,
              flightNumber: `${ev.airline} ${ev.flightNumber}`,
              departureDate: ev.departureDate || null,
              status: lookup.success && candidates.length === 1 ? 'Success' : 'Error',
              statusCode: lookup.success && candidates.length === 1 ? 200 : 404,
              errorMessage:
                lookup.success && candidates.length === 1
                  ? `Email scanner route auto-detect (${lookup.source || 'aviation-db'})`
                  : candidates.length > 1
                  ? `Multiple routes found (${candidates.length}); left blank for review`
                  : lookup.error || 'Route not found',
              durationMs,
            });
          } catch {
            // Ignore log insert errors
          }
        }
      } catch {
        // Ignore transient lookup errors
      }
    }
  }

  const validEvents = events.filter((ev) => validateRequiredFlightFields(ev).valid);
  if (
    validEvents.length > 0 &&
    !validEvents.some((ev) => (typeof ev.price === 'number' && ev.price > 0) || ev.isPoints === 1)
  ) {
    const donor = events.find(
      (ev) =>
        ev.eventType === validEvents[0].eventType &&
        ((typeof ev.price === 'number' && ev.price > 0) ||
          ev.isPoints === 1 ||
          (typeof ev.taxesAmount === 'number' && ev.taxesAmount > 0))
    );
    if (donor) {
      validEvents[0] = {
        ...validEvents[0],
        price: donor.price ?? null,
        nonFareExtrasAmount: donor.nonFareExtrasAmount ?? null,
        currency: donor.currency ?? null,
        isPoints: donor.isPoints ? 1 : 0,
        taxesAmount: donor.taxesAmount ?? null,
        taxesCurrency: donor.taxesCurrency ?? null,
      };
    }
  }

  const completeEvents = pairRoundTripEmailEvents(
    coalesceConnectingEmailEvents(validEvents)
  );

  return {
    messageId,
    subject,
    fromAddress,
    emailDate,
    unwrappedRfc822,
    icsAttachmentsCount: icsPayloads.length,
    events: completeEvents,
  };
}

export async function inspectEmailBuffer(rawSource: Buffer): Promise<EmailParseDiagnosticResult> {
  const envelope = await unwrapEmailEnvelope(rawSource);
  const preprocessed = preprocessEmailContent({
    fromAddress: envelope.fromAddress,
    subject: envelope.subject,
    emailDate: envelope.emailDate,
    textBody: envelope.textBody,
    htmlBody: envelope.htmlBody,
  });

  const settings = settingsDb.get();
  const configuredPointsCurrencies = parseConfiguredPointsCurrencies(settings?.pointsCurrencies);
  const selfEmailBlocked = isFlightSentrySelfEmail(
    envelope.fromAddress,
    envelope.subject,
    settings?.smtpFrom
  );

  const senderDomain = resolveSenderDomain(preprocessed.effectiveFromAddress);
  const knownTravelSender = isKnownTravelSender(senderDomain);
  const resolvedCarrier =
    detectCarrierFromDomain(senderDomain) ||
    detectCarrierFromText(preprocessed.combinedText);

  const schemaEvents = selfEmailBlocked
    ? []
    : extractSchemaOrgFlightEvents(
        envelope.htmlBody,
        envelope.subject || '',
        envelope.textBody,
        configuredPointsCurrencies,
        envelope.emailDate,
        envelope.fromAddress
      );

  const icsEvents =
    selfEmailBlocked || envelope.icsPayloads.length === 0
      ? []
      : extractIcsFlightEvents(
          envelope.icsPayloads,
          envelope.subject || '',
          envelope.textBody,
          envelope.emailDate
        );

  const heuristicEvents = selfEmailBlocked
    ? []
    : extractHeuristicFlightEvents({
        fromAddress: envelope.fromAddress,
        subject: envelope.subject,
        emailDate: envelope.emailDate,
        textBody: envelope.textBody,
        htmlBody: envelope.htmlBody,
        configuredPointsCurrencies,
      });

  const rawTierEvents: ParsedFlightEmailEvent[] =
    schemaEvents.length > 0
      ? schemaEvents.map((e) => ({ ...e }))
      : icsEvents.length > 0
      ? icsEvents.map((e) => ({ ...e }))
      : heuristicEvents.map((e) => ({ ...e }));

  const fallbackTxDate = extractIsoDatePrefix(envelope.emailDate);
  for (const ev of rawTierEvents) {
    if (!ev.transactionDate && fallbackTxDate) {
      ev.transactionDate = fallbackTxDate;
    }
    if ((!ev.origin || !ev.destination) && ev.airline && ev.flightNumber) {
      try {
        const lookup = await lookupFlightRoute(ev.airline, ev.flightNumber, ev.departureDate);
        const candidates = lookup.routes || [];
        let resolvedCandidate =
          lookup.success && candidates.length === 1 ? candidates[0] : null;
        if (!resolvedCandidate && lookup.success && candidates.length > 1) {
          const matchingByKnownEndpoint = candidates.filter(
            (c) =>
              (ev.origin && c.origin === ev.origin) ||
              (ev.destination && c.destination === ev.destination)
          );
          if (matchingByKnownEndpoint.length === 1) {
            resolvedCandidate = matchingByKnownEndpoint[0];
          }
        }
        if (resolvedCandidate) {
          ev.origin = resolvedCandidate.origin;
          ev.destination = resolvedCandidate.destination;
        }
      } catch {
        // Ignore transient lookup errors during diagnostic preview
      }
    }
  }

  let classification: EmailClassificationTrace = classifyEmailEventWithTrace(
    preprocessed.cleanSubject,
    preprocessed.htmlText || preprocessed.plainText
  );

  if (schemaEvents.length > 0) {
    const firstType = schemaEvents[0].eventType;
    classification = classifyStructuredTierWithTrace({
      tier: schemaEvents[0].parserSource === 'schema_org_microdata' ? 'schema_org_microdata' : 'schema_org',
      isStructuredCancel: firstType === 'cancellation' && classification.eventType !== 'cancellation',
      isStructuredReschedule:
        firstType === 'schedule_change' && classification.eventType !== 'schedule_change',
      subject: preprocessed.cleanSubject,
      bodyText: preprocessed.htmlText || preprocessed.plainText,
    }).trace;
  } else if (icsEvents.length > 0) {
    const firstType = icsEvents[0].eventType;
    classification = classifyStructuredTierWithTrace({
      tier: 'ics',
      isStructuredCancel: firstType === 'cancellation' && classification.eventType !== 'cancellation',
      subject: preprocessed.cleanSubject,
      bodyText: preprocessed.htmlText || preprocessed.plainText,
    }).trace;
  }

  const existingFlights = flightDb.getAll();
  const fallbackId = envelope.messageId || `preview:${Date.now()}`;
  const candidateLegs: EmailCandidateLegDiagnostic[] = [];
  const enrichedEvents: EmailParseDiagnosticResult['events'] = [];
  const completeRawEvents: ParsedFlightEmailEvent[] = [];

  rawTierEvents.forEach((rawEv, idx) => {
    const completeness = validateRequiredFlightFields(rawEv);
    if (!completeness.valid) {
      candidateLegs.push({
        legIndex: idx + 1,
        parserSource: rawEv.parserSource,
        rawEventType: rawEv.eventType,
        finalEventType: rawEv.eventType,
        origin: rawEv.origin ?? null,
        destination: rawEv.destination ?? null,
        departureDate: rawEv.departureDate ?? null,
        airline: rawEv.airline ?? null,
        flightNumber: rawEv.flightNumber ?? null,
        pnr: rawEv.pnr ?? null,
        price: rawEv.price ?? null,
        currency: rawEv.currency ?? null,
        passedCompletenessGate: false,
        missingRequiredFields: completeness.missingFields,
        matchedFlightId: null,
        correlationNote: `Dropped by 6-field completeness gate (missing: ${completeness.missingFields.join(', ')}).`,
      });
      return;
    }
    completeRawEvents.push(rawEv);
  });

  if (
    completeRawEvents.length > 0 &&
    !completeRawEvents.some(
      (ev) => (typeof ev.price === 'number' && ev.price > 0) || ev.isPoints === 1
    )
  ) {
    const donor = rawTierEvents.find(
      (ev) =>
        ev.eventType === completeRawEvents[0].eventType &&
        ((typeof ev.price === 'number' && ev.price > 0) ||
          ev.isPoints === 1 ||
          (typeof ev.taxesAmount === 'number' && ev.taxesAmount > 0))
    );
    if (donor) {
      completeRawEvents[0] = {
        ...completeRawEvents[0],
        price: donor.price ?? null,
        nonFareExtrasAmount: donor.nonFareExtrasAmount ?? null,
        currency: donor.currency ?? null,
        isPoints: donor.isPoints ? 1 : 0,
        taxesAmount: donor.taxesAmount ?? null,
        taxesCurrency: donor.taxesCurrency ?? null,
      };
    }
  }

  const mergedEvents = pairRoundTripEmailEvents(
    coalesceConnectingEmailEvents(completeRawEvents)
  );

  mergedEvents.forEach((rawEv, idx) => {
    const correlated = correlateEventWithTrackedFlights(rawEv, existingFlights);
    if (!correlated) {
      candidateLegs.push({
        legIndex: idx + 1,
        parserSource: rawEv.parserSource,
        rawEventType: rawEv.eventType,
        finalEventType: 'dropped_non_material_schedule_change',
        origin: rawEv.origin ?? null,
        destination: rawEv.destination ?? null,
        departureDate: rawEv.departureDate ?? null,
        airline: rawEv.airline ?? null,
        flightNumber: rawEv.flightNumber ?? null,
        pnr: rawEv.pnr ?? null,
        price: rawEv.price ?? null,
        currency: rawEv.currency ?? null,
        passedCompletenessGate: true,
        missingRequiredFields: [],
        matchedFlightId: null,
        correlationNote:
          'Dropped by eventCorrelator: schedule_change did not match an active tracked flight or contained no material route/flight/date/time change.',
      });
      return;
    }

    const { event: ev, matchedFlightId } = correlated;
    const dedupeKey = buildEventDedupeKey(ev, fallbackId);
    const alreadyInInbox = isDuplicateEmailEvent(envelope.messageId, dedupeKey);

    let correlationNote = 'No existing tracked flight matched; will stage as a standalone event.';
    if (rawEv.eventType === 'new_booking' && ev.eventType === 'rebook' && matchedFlightId) {
      correlationNote = `Upgraded new_booking → rebook (matched existing Booked Flight #${matchedFlightId} on same carrier, flight #, route, and date).`;
    } else if (ev.eventType === 'new_booking' && matchedFlightId) {
      correlationNote = `Matched existing Watching Flight #${matchedFlightId}; applying will convert it to Booked in place.`;
    } else if (matchedFlightId) {
      correlationNote = `Matched existing Tracked Flight #${matchedFlightId}.`;
    }

    candidateLegs.push({
      legIndex: idx + 1,
      parserSource: ev.parserSource,
      rawEventType: rawEv.eventType,
      finalEventType: ev.eventType,
      origin: ev.origin ?? null,
      destination: ev.destination ?? null,
      departureDate: ev.departureDate ?? null,
      airline: ev.airline ?? null,
      flightNumber: ev.flightNumber ?? null,
      pnr: ev.pnr ?? null,
      price: ev.price ?? null,
      currency: ev.currency ?? null,
      passedCompletenessGate: true,
      missingRequiredFields: [],
      matchedFlightId,
      correlationNote,
    });

    enrichedEvents.push({
      ...ev,
      matchedFlightId,
      dedupeKey,
      alreadyInInbox,
    });
  });

  const completeEvents = rawTierEvents.filter((ev) => validateRequiredFlightFields(ev).valid);
  const parserTierHit: EmailParserSource | 'none' =
    completeEvents.length > 0 ? completeEvents[0].parserSource : 'none';

  let skipReason: string | null = null;
  if (enrichedEvents.length === 0) {
    if (selfEmailBlocked) {
      skipReason = 'Ignored: FlightSentry outbound notification email (self-loop protection).';
    } else if (!knownTravelSender && schemaEvents.length === 0 && envelope.icsPayloads.length === 0) {
      skipReason = `Rejected: Sender domain "${senderDomain || 'unknown'}" is not a recognized airline or OTA, and no Schema.org FlightReservation or .ics calendar was found.`;
    } else if (classification.eventType === null && rawTierEvents.length === 0) {
      skipReason = `Skipped: ${classification.explanation}`;
    } else if (completeEvents.length > 0 && enrichedEvents.length === 0) {
      skipReason =
        'Dropped: Schedule change event did not match any active tracked flight or introduced no material schedule change.';
    } else {
      const missingSummary =
        candidateLegs.length > 0 && candidateLegs[0].missingRequiredFields.length > 0
          ? ` Missing on candidate leg: ${candidateLegs[0].missingRequiredFields.join(', ')}.`
          : '';
      skipReason = `Dropped: Email did not contain all 6 required flight fields (Origin, Destination, Departure Date, Airline, Flight #, and PNR).${missingSummary}`;
    }
  }

  const rawItineraryWin = extractItineraryWindow(preprocessed.combinedText);
  const rawPaymentWin = extractPaymentWindow(preprocessed.combinedText);

  const effectiveTransactionDate =
    enrichedEvents[0]?.transactionDate ||
    preprocessed.transactionDate ||
    extractIsoDatePrefix(envelope.emailDate);

  return {
    messageId: envelope.messageId,
    subject: envelope.subject,
    fromAddress: envelope.fromAddress,
    effectiveFromAddress: preprocessed.effectiveFromAddress,
    senderDomain,
    resolvedCarrier: enrichedEvents[0]?.airline || resolvedCarrier,
    emailDate: envelope.emailDate,
    effectiveTransactionDate,
    unwrappedRfc822: envelope.unwrappedRfc822,
    icsAttachmentsCount: envelope.icsPayloads.length,
    parserTierHit,
    events: enrichedEvents,
    skipReason,
    devTrace: {
      knownTravelSender,
      selfEmailBlocked,
      tiersEvaluated: {
        schemaOrgCount: schemaEvents.length,
        icsAttachmentCount: envelope.icsPayloads.length,
        icsEventsCount: icsEvents.length,
        heuristicEventsCount: heuristicEvents.length,
      },
      classification,
      candidateLegs,
      itineraryWindowPreview: rawItineraryWin ? rawItineraryWin.slice(0, 1800) : null,
      paymentWindowPreview:
        rawPaymentWin && rawPaymentWin !== preprocessed.combinedText
          ? rawPaymentWin.slice(0, 1200)
          : null,
    },
  };
}

export async function scanAccount(
  account: ImapAccount,
  lockOwnerPrefix = 'scanner'
): Promise<AccountScanResult> {
  const lockOwner = `${lockOwnerPrefix}:${process.pid}:${crypto.randomUUID()}`;
  if (!imapAccountsDb.acquireScanLock(account.id, lockOwner)) {
    return {
      accountId: account.id,
      accountLabel: account.label,
      messagesFetched: 0,
      eventsAdded: 0,
      addedItems: [],
      baselineReset: false,
      skippedLocked: true,
    };
  }

  const checkedAt = new Date().toISOString();
  const addedItems: InboxEmailItem[] = [];

  try {
    const plaintextPassword = decryptSecret(account.encryptedPassword);
    const fetchResult = await fetchNewMessages(account, plaintextPassword, 50);

    if (fetchResult.baselineReset) {
      imapAccountsDb.updateScanCursor(
        account.id,
        fetchResult.nextLastUid,
        fetchResult.uidValidity,
        checkedAt
      );
      return {
        accountId: account.id,
        accountLabel: account.label,
        messagesFetched: 0,
        eventsAdded: 0,
        addedItems: [],
        baselineReset: true,
      };
    }

    const existingFlights = flightDb.getAll();

    for (const msg of fetchResult.messages) {
      let parsedEmail: Awaited<ReturnType<typeof parseEmailBuffer>>;
      try {
        parsedEmail = await parseEmailBuffer(msg.source);
      } catch (parseErr: any) {
        const parseErrorMsg = parseErr?.message || 'Malformed MIME message';
        console.error(
          `[EmailScanner] Failed to parse message UID ${msg.uid} on account "${account.label}":`,
          parseErr
        );
        emailScanLogsDb.insert({
          accountId: account.id,
          accountLabel: account.label,
          messageId: null,
          emailSubject: `UID ${msg.uid}`,
          emailFrom: null,
          outcome: 'skipped',
          reason: `Parse error: ${parseErrorMsg}`,
          eventsCount: 0,
        });
        continue;
      }

      const fallbackId = parsedEmail.messageId || `${account.id}:${msg.uid}`;
      const effectiveEmailDate =
        parsedEmail.emailDate ||
        (msg.internalDate ? msg.internalDate.toISOString() : null);
      const fallbackTxDate = extractIsoDatePrefix(effectiveEmailDate);

      if (parsedEmail.events.length === 0) {
        emailScanLogsDb.insert({
          accountId: account.id,
          accountLabel: account.label,
          messageId: parsedEmail.messageId,
          emailSubject: parsedEmail.subject,
          emailFrom: parsedEmail.fromAddress,
          outcome: 'skipped',
          reason: 'No actionable flight confirmation, schedule change, or cancellation found',
          eventsCount: 0,
        });
        continue;
      }

      let queuedForMessage = 0;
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
          accountId: account.id,
          accountLabel: account.label,
          messageId: parsedEmail.messageId,
          emailSubject: parsedEmail.subject,
          emailFrom: parsedEmail.fromAddress,
          emailDate: effectiveEmailDate,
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
          returnOrigin: event.returnOrigin ?? null,
          returnDestination: event.returnDestination ?? null,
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
          queuedForMessage += 1;
        }
      }

      if (queuedForMessage > 0) {
        if (parsedEmail.messageId) {
          inboxEmailsDb.markMessageSeen(parsedEmail.messageId, account.id);
        }
        const tierLabel = parsedEmail.events[0]?.parserSource || 'heuristic';
        emailScanLogsDb.insert({
          accountId: account.id,
          accountLabel: account.label,
          messageId: parsedEmail.messageId,
          emailSubject: parsedEmail.subject,
          emailFrom: parsedEmail.fromAddress,
          outcome: 'queued',
          reason: `Queued ${queuedForMessage} flight event(s) via ${tierLabel}`,
          eventsCount: queuedForMessage,
        });
      } else if (duplicateCount > 0) {
        emailScanLogsDb.insert({
          accountId: account.id,
          accountLabel: account.label,
          messageId: parsedEmail.messageId,
          emailSubject: parsedEmail.subject,
          emailFrom: parsedEmail.fromAddress,
          outcome: 'duplicate',
          reason: `Already seen or queued (${duplicateCount} duplicate event(s))`,
          eventsCount: 0,
        });
      }
    }

    imapAccountsDb.updateScanCursor(
      account.id,
      fetchResult.nextLastUid,
      fetchResult.uidValidity,
      checkedAt
    );

    return {
      accountId: account.id,
      accountLabel: account.label,
      messagesFetched: fetchResult.messages.length,
      eventsAdded: addedItems.length,
      addedItems,
      baselineReset: false,
    };
  } catch (err: any) {
    const errorMessage = err?.message || 'IMAP scan failed';
    console.error(`[EmailScanner] Error scanning account "${account.label}":`, errorMessage);
    imapAccountsDb.recordError(account.id, errorMessage, checkedAt);

    return {
      accountId: account.id,
      accountLabel: account.label,
      messagesFetched: 0,
      eventsAdded: 0,
      addedItems: [],
      baselineReset: false,
      error: errorMessage,
    };
  } finally {
    imapAccountsDb.releaseScanLock(account.id, lockOwner);
  }
}

const DEFAULT_IMAP_SCAN_CONCURRENCY = 3;

export async function scanAllEnabledAccounts(
  lockOwnerPrefix = 'scanner',
  maxConcurrency = DEFAULT_IMAP_SCAN_CONCURRENCY
): Promise<BatchScanResult> {
  const enabledAccounts = imapAccountsDb.getEnabled();
  const accountResults: AccountScanResult[] = new Array(enabledAccounts.length);
  const allAddedItems: InboxEmailItem[] = [];
  let totalMessagesFetched = 0;

  if (enabledAccounts.length > 0) {
    const concurrency = Math.max(1, Math.min(maxConcurrency, enabledAccounts.length));
    let nextIndex = 0;

    const worker = async () => {
      while (nextIndex < enabledAccounts.length) {
        const idx = nextIndex++;
        const account = enabledAccounts[idx];
        accountResults[idx] = await scanAccount(account, lockOwnerPrefix);
      }
    };

    const workers = Array.from({ length: concurrency }, () => worker());
    await Promise.allSettled(workers);

    for (const result of accountResults) {
      if (!result) continue;
      totalMessagesFetched += result.messagesFetched;
      allAddedItems.push(...result.addedItems);
    }
  }

  return {
    scannedAccounts: enabledAccounts.length,
    totalMessagesFetched,
    totalEventsAdded: allAddedItems.length,
    addedItems: allAddedItems,
    accountResults: accountResults.filter(Boolean),
  };
}