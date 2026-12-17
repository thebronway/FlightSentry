import { EmailQueueEventType } from '../../../types';
import { detectAirlineInText, isValidAirlineCode, normalizeAirlineCode, resolveAirlineFromDomain } from '../../../utils/airline';
import { INTERNATIONAL_AIRLINE_DOMAINS, OTA_DOMAINS } from './constants';
import { isValidIataAirline, isValidPnrCode } from './aviationValidator';
import { classifyEmailEventWithTrace, hasCancellationSignal, hasScheduleChangeSignal } from './eventClassifier';

export { classifyEmailEventWithTrace, hasCancellationSignal, hasScheduleChangeSignal };

export function resolveSenderDomain(fromAddress?: string | null): string {
  if (!fromAddress) return '';
  const angleMatch = fromAddress.match(/<([^>]+)>/);
  const email = (angleMatch ? angleMatch[1] : fromAddress).trim().toLowerCase();
  const atIdx = email.lastIndexOf('@');
  if (atIdx === -1) return '';
  return email.slice(atIdx + 1).trim();
}

export function detectCarrierFromDomain(domain: string): string | null {
  if (!domain) return null;
  const fromCatalog = resolveAirlineFromDomain(domain);
  if (fromCatalog) return fromCatalog;

  const lower = domain.toLowerCase();
  for (const [airlineDomain, code] of Object.entries(INTERNATIONAL_AIRLINE_DOMAINS)) {
    if (lower === airlineDomain || lower.endsWith(`.${airlineDomain}`)) {
      return code;
    }
  }
  return null;
}

export function detectCarrierFromText(text: string): string | null {
  return detectAirlineInText(text);
}

export function isKnownTravelSender(domain: string): boolean {
  if (!domain) return false;
  if (detectCarrierFromDomain(domain)) return true;
  if (OTA_DOMAINS.some((ota) => domain === ota || domain.endsWith(`.${ota}`))) {
    return true;
  }
  return false;
}

export function classifyEventType(
  subject: string,
  text: string
): EmailQueueEventType | null {
  return classifyEmailEventWithTrace(subject, text).eventType;
}

const PARTNER_PNR_PREFIX_REGEX =
  /\b(?:partner|operating(?:\s+carrier|\s+airline)?|other\s+airline)\s*$/i;

function detectLabelCarrierPrefix(text: string, labelStartIndex: number): {
  carrier: string | null;
  isPartnerLabel: boolean;
} {
  const before = text.slice(Math.max(0, labelStartIndex - 42), labelStartIndex).trim();
  if (!before) return { carrier: null, isPartnerLabel: false };
  if (PARTNER_PNR_PREFIX_REGEX.test(before)) {
    return { carrier: null, isPartnerLabel: true };
  }
  const detected = detectAirlineInText(before);
  if (detected) {
    return { carrier: detected, isPartnerLabel: false };
  }
  const tailCodeMatch = before.match(/\b([A-Z]{2}|[A-Z]\d|\d[A-Z])$/);
  if (tailCodeMatch && isValidIataAirline(tailCodeMatch[1])) {
    return { carrier: tailCodeMatch[1], isPartnerLabel: false };
  }
  return { carrier: null, isPartnerLabel: false };
}

export function extractPartnerPnrs(
  text: string,
  primaryPnr: string | null,
  bookingCarrier?: string | null
): { operatingPnr: string | null; byCarrier: Record<string, string> } {
  const normalizedPrimary = (primaryPnr || '').trim().toUpperCase();
  const normalizedBooking = (bookingCarrier || '').trim().toUpperCase();
  const byCarrier: Record<string, string> = {};
  let firstOperating: string | null = null;

  const labeledRegex =
    /\b(?:confirmation\s+(?:code|number|no\.?|#|id)|record\s*locator|booking\s*(?:ref(?:erence)?|code|id)|reservation\s+(?:code|number|no\.?|#|id)|pnr)(?:\s*\(([A-Z]{2}|[A-Za-z\s]{3,28})\))?\s*(?:is|:|#|-|\|)?\s*([A-Za-z0-9]{5,7})\b/gi;

  let match: RegExpExecArray | null;
  while ((match = labeledRegex.exec(text)) !== null) {
    const rawToken = match[2];
    if (!rawToken || rawToken !== rawToken.toUpperCase() || !isValidPnrCode(rawToken)) {
      continue;
    }
    if (normalizedPrimary && rawToken === normalizedPrimary) {
      continue;
    }

    const parenHint = (match[1] || '').trim();
    const parenCarrier = parenHint ? normalizeAirlineCode(parenHint) : null;
    const prefixInfo = detectLabelCarrierPrefix(text, match.index);
    const resolvedCarrier =
      (parenCarrier && isValidAirlineCode(parenCarrier) ? parenCarrier : null) ||
      prefixInfo.carrier;

    const isPartner =
      prefixInfo.isPartnerLabel ||
      Boolean(resolvedCarrier && (!normalizedBooking || resolvedCarrier !== normalizedBooking));

    if (isPartner) {
      if (resolvedCarrier && !byCarrier[resolvedCarrier]) {
        byCarrier[resolvedCarrier] = rawToken;
      }
      if (!firstOperating) {
        firstOperating = rawToken;
      }
    }
  }

  return { operatingPnr: firstOperating, byCarrier };
}

export function extractPnr(
  text: string,
  subject?: string,
  bookingCarrier?: string | null
): string | null {
  const normalizedBooking = (bookingCarrier || '').trim().toUpperCase();
  // Require explicit confirmation/locator label (never bare "confirmation" followed by prose like "confirmation email")
  // and verify the captured PNR token is uppercase in the raw text.
  const labeledRegex =
    /\b(?:confirmation\s+(?:code|number|no\.?|#|id)|record\s*locator|booking\s*(?:ref(?:erence)?|code|id)|reservation\s+(?:code|number|no\.?|#|id)|pnr)(?:\s*\(([A-Z]{2}|[A-Za-z\s]{3,28})\))?\s*(?:is|:|#|-|\|)?\s*([A-Za-z0-9]{5,7})\b/gi;

  let fallbackCandidate: string | null = null;
  let genericCandidate: string | null = null;
  let match: RegExpExecArray | null;

  while ((match = labeledRegex.exec(text)) !== null) {
    const rawToken = match[2];
    if (!rawToken || rawToken !== rawToken.toUpperCase()) continue;
    if (!isValidPnrCode(rawToken)) continue;

    const parenHint = (match[1] || '').trim();
    const parenCarrier = parenHint ? normalizeAirlineCode(parenHint) : null;
    const prefixInfo = detectLabelCarrierPrefix(text, match.index);
    const labelCarrier =
      (parenCarrier && isValidAirlineCode(parenCarrier) ? parenCarrier : null) ||
      prefixInfo.carrier;

    if (!fallbackCandidate) fallbackCandidate = rawToken;

    if (normalizedBooking && labelCarrier === normalizedBooking) {
      return rawToken;
    }
    if (!prefixInfo.isPartnerLabel && !labelCarrier && !genericCandidate) {
      genericCandidate = rawToken;
    }
  }

  if (genericCandidate) return genericCandidate;

  if (subject) {
    const subjectSuffixMatch = subject.match(
      /(?:[-–—]\s*|\()([A-Z0-9]{5,7})\)?\s*$/
    );
    if (subjectSuffixMatch) {
      const candidate = subjectSuffixMatch[1];
      if (isValidPnrCode(candidate)) {
        return candidate;
      }
    }
  }

  return fallbackCandidate;
}

export function extractFlightIdentity(
  text: string,
  resolvedCarrier: string | null
): { airline: string | null; flightNumber: string | null } {
  // 1. Explicit Carrier + Flight Number (e.g., "B6 1888", "DL 1428", "UA 1328", "AA104")
  const carrierFlightRegex = /\b([A-Z]{2}|[A-Z]\d|\d[A-Z])\s*#?\s*(\d{1,4})\b(?!\s*:\d{2})/g;
  let match: RegExpExecArray | null;
  while ((match = carrierFlightRegex.exec(text)) !== null) {
    const rawCode = match[1].toUpperCase();
    const num = match[2];
    if (isValidIataAirline(rawCode, resolvedCarrier)) {
      return { airline: rawCode, flightNumber: num };
    }
  }

  // 2. Full Carrier Name + Flight Number (e.g., "DELTA 397", "ALASKA 6", "UNITED 142")
  const namedFlightRegex =
    /\b([A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+)?)\s+(\d{1,4})\b(?!\s*:\d{2})/g;
  while ((match = namedFlightRegex.exec(text)) !== null) {
    const candidateName = match[1].trim();
    const num = match[2];
    const code = normalizeAirlineCode(candidateName);
    if (isValidAirlineCode(code)) {
      return { airline: code, flightNumber: num };
    }
  }

  // 3. "Flight # 1888" or "Flight 1888" paired with carrier resolved from local block or sender domain
  const localCarrier = detectCarrierFromText(text) || resolvedCarrier;
  const flightOnlyRegex = /\bflight\s*(#|number|no\.?)?\s*:?\s*(\d{1,4})\b/gi;
  while ((match = flightOnlyRegex.exec(text)) !== null) {
    const hasExplicitMarker = Boolean(match[1]);
    const num = match[2];
    if (!hasExplicitMarker && /^[1-9]$/.test(num)) {
      const after = text.slice(
        match.index + match[0].length,
        match.index + match[0].length + 40
      );
      if (
        /^\s*(?:of\s+\d+\b|[·•.:|-]\s*(?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|Outbound|Inbound|Return|Depart|Arriv)[a-z]*)\b)/i.test(
          after
        )
      ) {
        continue;
      }
    }
    if (localCarrier) {
      return { airline: localCarrier, flightNumber: num };
    }
  }

  return { airline: localCarrier, flightNumber: null };
}