import crypto from 'crypto';
import { EmailParseDiagnosticResult, EmailParserSource, EmailQueueItem, ImapAccount, ParsedFlightEmailEvent } from '../../types';
import { imapAccountsDb } from '../../db/imapAccounts';
import { emailQueueDb } from '../../db/emailQueue';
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
import { detectCarrierFromDomain, detectCarrierFromText, isKnownTravelSender, resolveSenderDomain } from './parser/identityExtractor';
import { validateRequiredFlightFields } from './parser/aviationValidator';
import { preprocessEmailContent } from './parser/textPreprocessor';
import { isFlightSentrySelfEmail, unwrapEmailEnvelope } from './envelopeUnwrapper';
import { correlateEventWithTrackedFlights, findMatchingFlightId, reconcilePendingQueueForEvent } from './eventCorrelator';

export { correlateEventWithTrackedFlights, findMatchingFlightId, reconcilePendingQueueForEvent };

export interface AccountScanResult {
  accountId: number;
  accountLabel: string;
  messagesFetched: number;
  eventsQueued: number;
  queuedItems: EmailQueueItem[];
  baselineReset: boolean;
  skippedLocked?: boolean;
  error?: string;
}

export interface BatchScanResult {
  scannedAccounts: number;
  totalMessagesFetched: number;
  totalEventsQueued: number;
  queuedItems: EmailQueueItem[];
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
  const fallbackTxDate =
    emailDate && /^\d{4}-\d{2}-\d{2}/.test(emailDate) ? emailDate.slice(0, 10) : null;

  let events = extractSchemaOrgFlightEvents(
    htmlBody,
    subject || '',
    textBody,
    configuredPointsCurrencies,
    emailDate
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

        if (lookup.success && candidates.length === 1) {
          ev.origin = candidates[0].origin;
          ev.destination = candidates[0].destination;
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

  const completeEvents = events.filter((ev) => validateRequiredFlightFields(ev).valid);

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
    textBody: envelope.textBody,
    htmlBody: envelope.htmlBody,
  });

  const senderDomain = resolveSenderDomain(preprocessed.effectiveFromAddress);
  const resolvedCarrier =
    detectCarrierFromDomain(senderDomain) ||
    detectCarrierFromText(preprocessed.combinedText);

  const parsed = await parseEmailBuffer(rawSource, { recordRouteLookupLogs: false });
  const existingFlights = flightDb.getAll();
  const fallbackId = parsed.messageId || `preview:${Date.now()}`;

  const parserTierHit: EmailParserSource | 'none' =
    parsed.events.length > 0 ? parsed.events[0].parserSource : 'none';

  const enrichedEvents = parsed.events
    .map((rawEv) => {
      const correlated = correlateEventWithTrackedFlights(rawEv, existingFlights);
      if (!correlated) return null;
      const { event: ev, matchedFlightId } = correlated;
      const dedupeKey = buildEventDedupeKey(ev, fallbackId);
      const alreadyInQueue = isDuplicateEmailEvent(parsed.messageId, dedupeKey);
      return {
        ...ev,
        matchedFlightId,
        dedupeKey,
        alreadyInQueue,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  let skipReason: string | null = null;
  if (enrichedEvents.length === 0) {
    const settings = settingsDb.get();
    if (isFlightSentrySelfEmail(envelope.fromAddress, envelope.subject, settings?.smtpFrom)) {
      skipReason = 'Ignored: FlightSentry outbound notification email (self-loop protection).';
    } else if (!isKnownTravelSender(senderDomain) && envelope.icsPayloads.length === 0) {
      skipReason = `Rejected: Sender domain "${senderDomain || 'unknown'}" is not a recognized airline or OTA, and no Schema.org FlightReservation or .ics calendar was found.`;
    } else {
      skipReason =
        'Dropped: Email did not contain all 6 required flight fields (Origin, Destination, Departure Date, Airline, Flight #, and PNR).';
    }
  }

  const effectiveTransactionDate =
    enrichedEvents[0]?.transactionDate ||
    (parsed.emailDate && /^\d{4}-\d{2}-\d{2}/.test(parsed.emailDate)
      ? parsed.emailDate.slice(0, 10)
      : null);

  return {
    messageId: parsed.messageId,
    subject: parsed.subject,
    fromAddress: parsed.fromAddress,
    effectiveFromAddress: preprocessed.effectiveFromAddress,
    senderDomain,
    resolvedCarrier: enrichedEvents[0]?.airline || resolvedCarrier,
    emailDate: parsed.emailDate,
    effectiveTransactionDate,
    unwrappedRfc822: parsed.unwrappedRfc822,
    icsAttachmentsCount: parsed.icsAttachmentsCount,
    parserTierHit,
    events: enrichedEvents,
    skipReason,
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
      eventsQueued: 0,
      queuedItems: [],
      baselineReset: false,
      skippedLocked: true,
    };
  }

  const checkedAt = new Date().toISOString();
  const queuedItems: EmailQueueItem[] = [];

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
        eventsQueued: 0,
        queuedItems: [],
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
      const fallbackTxDate =
        effectiveEmailDate && /^\d{4}-\d{2}-\d{2}/.test(effectiveEmailDate)
          ? effectiveEmailDate.slice(0, 10)
          : null;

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

        const { skipEnqueue } = reconcilePendingQueueForEvent(event.eventType, matchedFlightId);
        if (skipEnqueue) {
          continue;
        }

        const insertedId = emailQueueDb.enqueue({
          accountId: account.id,
          accountLabel: account.label,
          messageId: parsedEmail.messageId,
          emailSubject: parsedEmail.subject,
          emailFrom: parsedEmail.fromAddress,
          emailDate: effectiveEmailDate,
          eventType: event.eventType,
          dedupeKey,
          pnr: event.pnr ?? null,
          airline: event.airline ?? null,
          flightNumber: event.flightNumber ?? null,
          origin: event.origin ?? null,
          destination: event.destination ?? null,
          departureDate: event.departureDate ?? null,
          departureTime: event.departureTime ?? null,
          arrivalTime: event.arrivalTime ?? null,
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

        const queued = emailQueueDb.getById(insertedId);
        if (queued) {
          queuedItems.push(queued);
          queuedForMessage += 1;
        }
      }

      if (queuedForMessage > 0) {
        if (parsedEmail.messageId) {
          emailQueueDb.markMessageSeen(parsedEmail.messageId, account.id);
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
      eventsQueued: queuedItems.length,
      queuedItems,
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
      eventsQueued: 0,
      queuedItems: [],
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
  const allQueuedItems: EmailQueueItem[] = [];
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
      allQueuedItems.push(...result.queuedItems);
    }
  }

  return {
    scannedAccounts: enabledAccounts.length,
    totalMessagesFetched,
    totalEventsQueued: allQueuedItems.length,
    queuedItems: allQueuedItems,
    accountResults: accountResults.filter(Boolean),
  };
}