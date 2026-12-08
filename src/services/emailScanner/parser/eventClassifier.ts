import { EmailClassificationRule, EmailClassificationTrace, EmailQueueEventType } from '../../../types';

const BOILERPLATE_SECTION_REGEX =
  /\b(?:(?:[a-z0-9]+\s+)?change\s*\/\s*cancel(?:lation)?\s+polic(?:y|ies)|cancel(?:lation)?\s+(?:and\s+refund\s+)?polic(?:y|ies)|terms\s+and\s+conditions(?:\s+of\s+transportation|\s+of\s+carriage)?|terms\s*&\s*conditions|contract\s+of\s+carriage|conditions\s+of\s+carriage|important\s+notices|customer\s+concerns|baggage\s+liability|denied\s+boarding\s*\(oversales\))\b/i;

const INLINE_POLICY_CLAUSE_PATTERNS: RegExp[] = [
  /\b(?:to|or)\s+change\s+or\s+cancel\s+(?:your\s+)?(?:flight|flights|booking|reservation|trip)s?\b/gi,
  /\b24\s+hours\b[^.\n]{0,120}?\bto\s+cancel\b[^.\n]{0,120}/gi,
  /\b(?:without\s+a\s+|no\s+|free\s+|subject\s+to\s+a\s+[$€£¥0-9.,]+\s+)?(?:change\s+(?:or|and)\s+)?cancel(?:lation)?\s+(?:fee|fees|charge|charges|penalty|penalties|polic(?:y|ies))\b/gi,
  /\bfee\s+for\s+changes\s+and\s+cancellations\b/gi,
  /\bconditions\s+governing\s+refunds,\s*delays,\s*cancellations\b/gi,
  /\bchange\s+and\s+cancel(?:lation)?\s+polic(?:y|ies)\b/gi,
  /\bfares,\s*services,\s*schedules,\s*and\s*fees\s+are\s+subject\s+to\s+change\b/gi,
  /\btaxes\s+and\s+fees\s+are\s+subject\s+to\s+change\b/gi,
];

const CANCELLATION_SIGNAL_PATTERNS: RegExp[] = [
  /(?<!\bif\s+)(?<!\bwhether\s+)\b(?:your\s+)?(?:flight|flights|reservation|booking|trip|itinerary|ticket)\b[^.!?\n]{0,90}?\b(?:(?:has|have)\s+been|was|were|is)\s+cancel(?:ed|led)\b/gi,
  /\b(?:flight|flights|reservation|booking|trip|itinerary|ticket)\s+cancel(?:ed|led)\b/gi,
  /\bcancel(?:ed|led)\s*:\s*(?:flight|reservation|booking|trip|itinerary)\b/gi,
  /\b(?:we(?:'ve|\s+have)|you(?:'ve|\s+have))\s+cancel(?:ed|led)\s+(?:your\s+)?(?:flight|flights|reservation|booking|trip|itinerary)\b/gi,
  /\b(?:flight|reservation|booking|trip|itinerary|ticket)\s+cancel(?:l)?ation(?:\s+(?:confirmation|notice|receipt|summary|details))?\b/gi,
  /\bcancel(?:l)?ation\s+(?:confirmation|confirmed|notice|summary|receipt)\b/gi,
  /\bcancel(?:l)?ation\s+of\s+(?:your\s+)?(?:flight|flights|reservation|booking|trip|itinerary)\b/gi,
  /\bvoided\s+ticket\b/gi,
];

const SCHEDULE_CHANGE_SIGNAL_PATTERNS: RegExp[] = [
  /\b(?:schedule|flight(?:\s+time)?|itinerary|time)\s+change(?:\s+(?:alert|notice|notification|for|on))?\b/gi,
  /\bupdated\s+(?:flight\s+)?itinerary\b/gi,
  /\bnew\s+(?:departure|arrival)\s+time\b/gi,
  /\b(?:your\s+)?flight\s+(?:schedule\s+|number\s+|time\s+)?has\s+changed\b/gi,
  /\b(?:departure|arrival)\s+time\s+has\s+changed\b/gi,
  /\b(?:you(?:'ve|\s+have)\s+been\s+|we(?:'ve|\s+have)\s+)?rebooked\b/gi,
  /\breaccommodat(?:ed|ion)\b/gi,
];

const SUBJECT_BOOKING_CONFIRMATION_PATTERNS: RegExp[] = [
  /\b(?:booking|reservation|flight|trip|travel|ticket|e-?ticket|itinerary)\s+(?:confirmation|confirmed|receipt)\b/gi,
  /\bconfirmation\s+(?:for|of)\s+/gi,
  /\byour\s+(?:[a-z0-9]+\s+)?(?:flight|trip)\s+(?:is\s+(?:confirmed|booked)|itinerary|confirmation|receipt)\b/gi,
  /\byou(?:'re|\s+are)\s+(?:all\s+set|booked|confirmed)\b/gi,
];

const BODY_BOOKING_SIGNAL_PATTERNS: RegExp[] = [
  /\b(?:confirmation|confirmed|booked|booking|reservation|itinerary|receipt|e-?ticket|ticketed|purchase\s+summary)\b/gi,
];

const NON_ACTIONABLE_PROMO_REGEX =
  /\b(?:mileage\s+statement|monthly\s+statement|account\s+summary|check-?in\s+is\s+now\s+open|time\s+to\s+check\s+in|rate\s+your\s+flight|how\s+was\s+your\s+flight|password\s+reset|verify\s+your\s+email)\b/i;

const STRONG_ITINERARY_ANCHOR_REGEX =
  /\b(?:confirmation\s*(?:code|number|#)?\s*(?:is|:)?\s*[A-Z0-9]{5,7}|record\s*locator\s*:?\s*[A-Z0-9]{5,7}|booking\s*ref(?:erence)?\s*:?\s*[A-Z0-9]{5,7}|your\s+flight\s+itinerary|ticket\s+number\s*:?\s*\d{10,14})\b/i;

function collectPatternMatches(text: string, patterns: RegExp[], maxItems = 4): string[] {
  if (!text) return [];
  const results: string[] = [];
  const seen = new Set<string>();

  for (const rawPattern of patterns) {
    const flags = rawPattern.flags.includes('g') ? rawPattern.flags : `${rawPattern.flags}g`;
    const regex = new RegExp(rawPattern.source, flags);
    let m: RegExpExecArray | null;
    while ((m = regex.exec(text)) !== null) {
      const snippet = m[0].replace(/\s+/g, ' ').trim();
      const key = snippet.toLowerCase();
      if (snippet && !seen.has(key)) {
        seen.add(key);
        results.push(snippet.slice(0, 120));
        if (results.length >= maxItems) {
          return results;
        }
      }
    }
  }

  return results;
}

export function stripPolicyAndFooterBoilerplate(rawText: string): {
  cleanedText: string;
  boilerplateCutHeading: string | null;
  suppressedSignals: string[];
} {
  if (!rawText) {
    return { cleanedText: '', boilerplateCutHeading: null, suppressedSignals: [] };
  }

  const suppressed: string[] = [];
  const seenSuppressed = new Set<string>();
  const addSuppressed = (label: string) => {
    const normalized = label.replace(/\s+/g, ' ').trim();
    const key = normalized.toLowerCase();
    if (normalized && !seenSuppressed.has(key) && suppressed.length < 6) {
      seenSuppressed.add(key);
      suppressed.push(normalized.slice(0, 140));
    }
  };

  let workingText = rawText;
  let boilerplateCutHeading: string | null = null;

  // Only cut footer policy sections that appear after the initial lead/header of the email
  const minCutOffset = Math.min(250, Math.floor(rawText.length * 0.25));
  const sectionRegex = new RegExp(BOILERPLATE_SECTION_REGEX.source, 'gi');
  let secMatch: RegExpExecArray | null;
  while ((secMatch = sectionRegex.exec(rawText)) !== null) {
    if (secMatch.index >= minCutOffset) {
      boilerplateCutHeading = secMatch[0].replace(/\s+/g, ' ').trim();
      const removedTail = rawText.slice(secMatch.index);
      workingText = rawText.slice(0, secMatch.index);

      const tailRawTriggers = collectPatternMatches(
        removedTail,
        [/\b[^.\n]{0,40}\bcancel(?:ed|led|lation|lations)?\b[^.\n]{0,40}/gi],
        3
      );
      for (const trig of tailRawTriggers) {
        addSuppressed(`[${boilerplateCutHeading}] "${trig}"`);
      }
      break;
    }
  }

  // Neutralize inline instructional / policy clauses that appear above the footer cut
  for (const clauseRegex of INLINE_POLICY_CLAUSE_PATTERNS) {
    const flags = clauseRegex.flags.includes('g') ? clauseRegex.flags : `${clauseRegex.flags}g`;
    const re = new RegExp(clauseRegex.source, flags);
    workingText = workingText.replace(re, (matched) => {
      addSuppressed(`[Inline Policy Clause] "${matched}"`);
      return ' ';
    });
  }

  return {
    cleanedText: workingText,
    boilerplateCutHeading,
    suppressedSignals: suppressed,
  };
}

export function hasCancellationSignal(text: string): boolean {
  if (!text) return false;
  const { cleanedText } = stripPolicyAndFooterBoilerplate(text);
  return collectPatternMatches(cleanedText, CANCELLATION_SIGNAL_PATTERNS, 1).length > 0;
}

export function hasScheduleChangeSignal(text: string): boolean {
  if (!text) return false;
  const { cleanedText } = stripPolicyAndFooterBoilerplate(text);
  return collectPatternMatches(cleanedText, SCHEDULE_CHANGE_SIGNAL_PATTERNS, 1).length > 0;
}

export function classifyEmailEventWithTrace(
  subject: string,
  bodyText: string
): EmailClassificationTrace {
  const cleanSubject = (subject || '').trim();
  const combinedRaw = `${cleanSubject}\n${bodyText || ''}`;

  const { cleanedText: cleanedBody, boilerplateCutHeading, suppressedSignals } =
    stripPolicyAndFooterBoilerplate(bodyText || '');
  const { cleanedText: cleanedSubject } = stripPolicyAndFooterBoilerplate(cleanSubject);

  const hasStrongItinerarySignal = STRONG_ITINERARY_ANCHOR_REGEX.test(combinedRaw);
  const promoMatches = collectPatternMatches(combinedRaw, [NON_ACTIONABLE_PROMO_REGEX], 2);

  if (!hasStrongItinerarySignal && promoMatches.length > 0) {
    return {
      eventType: null,
      decidingRule: 'excluded_non_actionable',
      explanation: `Excluded non-actionable email matching "${promoMatches[0]}" without an itinerary confirmation anchor.`,
      subjectSignals: [],
      bodySignals: promoMatches,
      suppressedBoilerplateSignals: suppressedSignals,
      boilerplateCutHeading,
    };
  }

  // 1. Subject-line explicit cancellation
  const subjectCancelMatches = collectPatternMatches(
    cleanedSubject,
    CANCELLATION_SIGNAL_PATTERNS,
    2
  );
  if (subjectCancelMatches.length > 0) {
    return {
      eventType: 'cancellation',
      decidingRule: 'subject_cancellation',
      explanation: `Subject line explicitly indicates a cancellation ("${subjectCancelMatches[0]}").`,
      subjectSignals: subjectCancelMatches,
      bodySignals: collectPatternMatches(cleanedBody, CANCELLATION_SIGNAL_PATTERNS, 2),
      suppressedBoilerplateSignals: suppressedSignals,
      boilerplateCutHeading,
    };
  }

  // 2. Subject-line explicit schedule change
  const subjectScheduleMatches = collectPatternMatches(
    cleanedSubject,
    SCHEDULE_CHANGE_SIGNAL_PATTERNS,
    2
  );
  if (subjectScheduleMatches.length > 0) {
    return {
      eventType: 'schedule_change',
      decidingRule: 'subject_schedule_change',
      explanation: `Subject line explicitly indicates a schedule change ("${subjectScheduleMatches[0]}").`,
      subjectSignals: subjectScheduleMatches,
      bodySignals: collectPatternMatches(cleanedBody, SCHEDULE_CHANGE_SIGNAL_PATTERNS, 2),
      suppressedBoilerplateSignals: suppressedSignals,
      boilerplateCutHeading,
    };
  }

  // 3. Subject-line explicit booking confirmation (guarded by checking the top hero/lead of the body)
  const subjectBookingMatches = collectPatternMatches(
    cleanedSubject,
    SUBJECT_BOOKING_CONFIRMATION_PATTERNS,
    2
  );
  const leadBodyWindow = cleanedBody.slice(0, 600);
  const leadCancelMatches = collectPatternMatches(leadBodyWindow, CANCELLATION_SIGNAL_PATTERNS, 2);
  const leadScheduleMatches = collectPatternMatches(
    leadBodyWindow,
    SCHEDULE_CHANGE_SIGNAL_PATTERNS,
    2
  );

  if (
    subjectBookingMatches.length > 0 &&
    leadCancelMatches.length === 0 &&
    leadScheduleMatches.length === 0
  ) {
    return {
      eventType: 'new_booking',
      decidingRule: 'subject_booking_confirmation',
      explanation: `Subject line declares a booking confirmation ("${subjectBookingMatches[0]}") with no cancellation or schedule-change notice in the email header/hero.`,
      subjectSignals: subjectBookingMatches,
      bodySignals: collectPatternMatches(cleanedBody, BODY_BOOKING_SIGNAL_PATTERNS, 3),
      suppressedBoilerplateSignals: suppressedSignals,
      boilerplateCutHeading,
    };
  }

  // 4. Cleaned body cancellation signals (policy/footer boilerplate already stripped)
  const bodyCancelMatches = collectPatternMatches(cleanedBody, CANCELLATION_SIGNAL_PATTERNS, 3);
  if (bodyCancelMatches.length > 0) {
    return {
      eventType: 'cancellation',
      decidingRule: 'body_cancellation',
      explanation: `Transactional email body contains an explicit cancellation notice ("${bodyCancelMatches[0]}") outside policy boilerplate.`,
      subjectSignals: subjectBookingMatches,
      bodySignals: bodyCancelMatches,
      suppressedBoilerplateSignals: suppressedSignals,
      boilerplateCutHeading,
    };
  }

  // 5. Cleaned body schedule-change signals
  const bodyScheduleMatches = collectPatternMatches(
    cleanedBody,
    SCHEDULE_CHANGE_SIGNAL_PATTERNS,
    3
  );
  if (bodyScheduleMatches.length > 0) {
    return {
      eventType: 'schedule_change',
      decidingRule: 'body_schedule_change',
      explanation: `Transactional email body contains a schedule-change notice ("${bodyScheduleMatches[0]}") outside policy boilerplate.`,
      subjectSignals: subjectBookingMatches,
      bodySignals: bodyScheduleMatches,
      suppressedBoilerplateSignals: suppressedSignals,
      boilerplateCutHeading,
    };
  }

  // 6. Standard booking confirmation keywords in subject or cleaned body
  const combinedCleaned = `${cleanedSubject}\n${cleanedBody}`;
  const bookingMatches = collectPatternMatches(combinedCleaned, BODY_BOOKING_SIGNAL_PATTERNS, 3);
  if (bookingMatches.length > 0) {
    const rule: EmailClassificationRule =
      subjectBookingMatches.length > 0 ? 'subject_booking_confirmation' : 'body_booking_confirmation';
    return {
      eventType: 'new_booking',
      decidingRule: rule,
      explanation: `Detected booking/itinerary keywords (${bookingMatches.map((m) => `"${m}"`).join(', ')}) with no cancellation or schedule-change signals.`,
      subjectSignals: subjectBookingMatches,
      bodySignals: bookingMatches,
      suppressedBoilerplateSignals: suppressedSignals,
      boilerplateCutHeading,
    };
  }

  return {
    eventType: null,
    decidingRule: 'no_event_signal',
    explanation: 'No booking confirmation, schedule change, or cancellation signals detected.',
    subjectSignals: [],
    bodySignals: [],
    suppressedBoilerplateSignals: suppressedSignals,
    boilerplateCutHeading,
  };
}

export function classifyStructuredTierWithTrace(params: {
  tier: 'schema_org' | 'schema_org_microdata' | 'ics';
  structuredStatusSignal?: string | null;
  isStructuredCancel?: boolean;
  isStructuredReschedule?: boolean;
  subject: string;
  bodyText: string;
}): { eventType: EmailQueueEventType; trace: EmailClassificationTrace } {
  const baseTrace = classifyEmailEventWithTrace(params.subject, params.bodyText);

  if (params.isStructuredCancel) {
    return {
      eventType: 'cancellation',
      trace: {
        ...baseTrace,
        eventType: 'cancellation',
        decidingRule:
          params.tier === 'ics' ? 'ics_method_or_status_cancel' : 'schema_org_status_cancelled',
        explanation:
          params.tier === 'ics'
            ? `iCalendar metadata explicitly declared cancellation (${params.structuredStatusSignal || 'METHOD:CANCEL / STATUS:CANCELLED'}).`
            : `Schema.org reservationStatus explicitly declared cancellation (${params.structuredStatusSignal || 'ReservationCancelled'}).`,
      },
    };
  }

  if (params.isStructuredReschedule) {
    return {
      eventType: 'schedule_change',
      trace: {
        ...baseTrace,
        eventType: 'schedule_change',
        decidingRule: 'schema_org_status_rescheduled',
        explanation: `Schema.org reservationStatus explicitly declared a schedule change (${params.structuredStatusSignal || 'ReservationRescheduled'}).`,
      },
    };
  }

  const resolvedType: EmailQueueEventType =
    baseTrace.eventType === 'cancellation'
      ? 'cancellation'
      : baseTrace.eventType === 'schedule_change' && params.tier !== 'ics'
      ? 'schedule_change'
      : 'new_booking';

  return {
    eventType: resolvedType,
    trace: {
      ...baseTrace,
      eventType: resolvedType,
      explanation:
        baseTrace.eventType === resolvedType
          ? baseTrace.explanation
          : `Structured ${params.tier} flight reservation defaulted to new_booking (no cancellation or schedule-change signals).`,
    },
  };
}