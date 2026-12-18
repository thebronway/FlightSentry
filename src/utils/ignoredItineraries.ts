import { IgnoredItineraryRule, PriceHistory, RouteItinerary } from '@/types';
import { cleanFlightNumber, isValidAirlineCode, normalizeAirlineCode } from './airline';
import { isMetroCode } from './coLocations';
import { parseItineraryMetadata } from './flightHelpers';
import { resolveCheckWinner, TrackedItineraryTarget } from './trackedItinerary';

const MAX_IGNORED_RULES = 100;

export function buildIgnoredRuleKey(rule: {
  airline: string;
  flightNumber: string;
  origin?: string | null;
  destination?: string | null;
}): string {
  const airline = (rule.airline || '').trim().toUpperCase();
  const flightNumber = cleanFlightNumber(rule.flightNumber || '', airline);
  const origin = (rule.origin || '').trim().toUpperCase();
  const destination = (rule.destination || '').trim().toUpperCase();
  return `${airline}|${flightNumber}|${origin}|${destination}`;
}

export function normalizeIgnoredRule(
  raw: Partial<IgnoredItineraryRule> | null | undefined
): IgnoredItineraryRule | null {
  if (!raw || typeof raw !== 'object') return null;

  const rawAirline = (raw.airline || '').trim().toUpperCase();
  const resolvedAirline = isValidAirlineCode(rawAirline)
    ? rawAirline
    : normalizeAirlineCode(rawAirline, raw.flightNumber);
  if (!isValidAirlineCode(resolvedAirline)) return null;

  const cleanedNum = cleanFlightNumber(raw.flightNumber || '', resolvedAirline);
  if (!cleanedNum || !/^\d{1,5}$/.test(cleanedNum)) return null;

  const rawOrig = (raw.origin || '').trim().toUpperCase();
  const origin =
    rawOrig && /^[A-Z]{3}$/.test(rawOrig) && !isMetroCode(rawOrig) ? rawOrig : null;

  const rawDest = (raw.destination || '').trim().toUpperCase();
  const destination =
    rawDest && /^[A-Z]{3}$/.test(rawDest) && !isMetroCode(rawDest) ? rawDest : null;

  if (origin && destination && origin === destination) {
    return null;
  }

  const rawLabel = typeof raw.label === 'string' ? raw.label.trim() : '';
  const label = rawLabel ? rawLabel.slice(0, 80) : null;

  return {
    airline: resolvedAirline,
    flightNumber: cleanedNum,
    ...(origin ? { origin } : {}),
    ...(destination ? { destination } : {}),
    ...(label ? { label } : {}),
  };
}

export function parseIgnoredItineraries(
  raw?: string | IgnoredItineraryRule[] | null
): IgnoredItineraryRule[] {
  if (!raw) return [];
  let parsed: unknown = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return [];
    }
  }

  if (!Array.isArray(parsed)) return [];

  const seen = new Set<string>();
  const result: IgnoredItineraryRule[] = [];

  for (const item of parsed) {
    const normalized = normalizeIgnoredRule(item as Partial<IgnoredItineraryRule>);
    if (!normalized) continue;
    const key = buildIgnoredRuleKey(normalized);
    if (!seen.has(key)) {
      seen.add(key);
      result.push(normalized);
      if (result.length >= MAX_IGNORED_RULES) break;
    }
  }

  return result;
}

export function serializeIgnoredItineraries(
  raw?: string | IgnoredItineraryRule[] | null
): string {
  return JSON.stringify(parseIgnoredItineraries(raw));
}

function segmentMatchesRule(
  segment: {
    airline?: string | null;
    flightNumber?: string | null;
    origin?: string | null;
    destination?: string | null;
  },
  rule: IgnoredItineraryRule
): boolean {
  const rawCarrier = (segment.airline || '').trim().toUpperCase();
  const segCarrier = isValidAirlineCode(rawCarrier)
    ? rawCarrier
    : normalizeAirlineCode(rawCarrier, segment.flightNumber || undefined);
  if (segCarrier !== rule.airline) return false;

  const segNum = cleanFlightNumber(segment.flightNumber || '', segCarrier);
  if (!segNum || segNum !== rule.flightNumber) return false;

  if (rule.origin) {
    const segOrig = (segment.origin || '').trim().toUpperCase();
    if (segOrig.length === 3 && !isMetroCode(segOrig) && segOrig !== rule.origin) {
      return false;
    }
  }

  if (rule.destination) {
    const segDest = (segment.destination || '').trim().toUpperCase();
    if (segDest.length === 3 && !isMetroCode(segDest) && segDest !== rule.destination) {
      return false;
    }
  }

  return true;
}

export function isItineraryIgnored(
  itinerary: Pick<RouteItinerary, 'airline' | 'flightNumber' | 'origin' | 'destination' | 'legs'>,
  rulesInput?: string | IgnoredItineraryRule[] | null
): boolean {
  const rules = Array.isArray(rulesInput) ? rulesInput : parseIgnoredItineraries(rulesInput);
  if (rules.length === 0) return false;

  for (const rule of rules) {
    if (segmentMatchesRule(itinerary, rule)) {
      return true;
    }
    if (Array.isArray(itinerary.legs) && itinerary.legs.length > 0) {
      if (itinerary.legs.some((leg) => segmentMatchesRule(leg, rule))) {
        return true;
      }
    }
  }

  return false;
}

export function addIgnoredRule(
  existingRaw: string | IgnoredItineraryRule[] | null | undefined,
  candidate: Partial<IgnoredItineraryRule>
): IgnoredItineraryRule[] {
  const normalized = normalizeIgnoredRule(candidate);
  const current = parseIgnoredItineraries(existingRaw);
  if (!normalized) return current;

  const targetKey = buildIgnoredRuleKey(normalized);
  if (current.some((r) => buildIgnoredRuleKey(r) === targetKey)) {
    return current;
  }

  return [...current, normalized].slice(0, MAX_IGNORED_RULES);
}

export function removeIgnoredRule(
  existingRaw: string | IgnoredItineraryRule[] | null | undefined,
  target: Partial<IgnoredItineraryRule>
): IgnoredItineraryRule[] {
  const current = parseIgnoredItineraries(existingRaw);
  const normalized = normalizeIgnoredRule(target);
  if (!normalized) return current;

  const exactKey = buildIgnoredRuleKey(normalized);
  return current.filter((rule) => {
    if (buildIgnoredRuleKey(rule) === exactKey) return false;
    // Also allow removing by carrier + flightNumber when origin/destination are omitted
    if (
      !normalized.origin &&
      !normalized.destination &&
      rule.airline === normalized.airline &&
      rule.flightNumber === normalized.flightNumber
    ) {
      return false;
    }
    return true;
  });
}

export function filterOutIgnoredItineraries(
  itineraries: RouteItinerary[],
  rulesInput?: string | IgnoredItineraryRule[] | null
): RouteItinerary[] {
  const rules = Array.isArray(rulesInput) ? rulesInput : parseIgnoredItineraries(rulesInput);
  if (rules.length === 0 || itineraries.length === 0) return itineraries;
  return itineraries.filter((it) => !isItineraryIgnored(it, rules));
}

export function isHistoryRecordDirectlyIgnored(
  record: Pick<PriceHistory, 'status' | 'airline' | 'flightNumber' | 'metadata'>,
  rulesInput?: string | IgnoredItineraryRule[] | null,
  fallbackOrigin?: string | null,
  fallbackDestination?: string | null
): boolean {
  if (record.status === 'Booked') return false;
  const rules = Array.isArray(rulesInput) ? rulesInput : parseIgnoredItineraries(rulesInput);
  if (rules.length === 0) return false;

  const itineraries = parseItineraryMetadata(record.metadata);
  if (itineraries.length > 0) {
    const primaryMatch = itineraries.find(
      (it) =>
        record.airline &&
        record.flightNumber &&
        (it.airline || '').toUpperCase() === record.airline.toUpperCase() &&
        cleanFlightNumber(it.flightNumber || '', it.airline) ===
          cleanFlightNumber(record.flightNumber, record.airline)
    );
    if (primaryMatch) {
      return isItineraryIgnored(primaryMatch, rules);
    }
  }

  if (!record.airline || !record.flightNumber) return false;
  const singleOrigin =
    fallbackOrigin && /^[A-Z]{3}$/.test(fallbackOrigin.trim().toUpperCase()) && !isMetroCode(fallbackOrigin)
      ? fallbackOrigin.trim().toUpperCase()
      : undefined;
  const singleDest =
    fallbackDestination && /^[A-Z]{3}$/.test(fallbackDestination.trim().toUpperCase()) && !isMetroCode(fallbackDestination)
      ? fallbackDestination.trim().toUpperCase()
      : undefined;

  return rules.some((rule) =>
    segmentMatchesRule(
      {
        airline: record.airline,
        flightNumber: record.flightNumber,
        origin: singleOrigin,
        destination: singleDest,
      },
      rule
    )
  );
}

/**
 * Projects a flight's `PriceHistory[]` for charts, carrier breakdowns, stop metrics, and corridor stats
 * by removing ignored itineraries from each check and recalculating each `Success` check's winning price/flight
 * (the tracked flight's own fare when `trackedTarget` is given, otherwise the cheapest).
 * Raw `PriceHistory[]` remains untouched in SQLite for Recorded Price Checks.
 */
export function projectHistoryExcludingIgnored(
  history: PriceHistory[],
  rulesInput?: string | IgnoredItineraryRule[] | null,
  flightContext?: { origin?: string | null; destination?: string | null; trackedTarget?: TrackedItineraryTarget | null }
): PriceHistory[] {
  const rules = Array.isArray(rulesInput) ? rulesInput : parseIgnoredItineraries(rulesInput);
  if (rules.length === 0 || history.length === 0) return history;

  const projected: PriceHistory[] = [];

  for (const record of history) {
    if (record.status !== 'Success') {
      projected.push(record);
      continue;
    }

    const itineraries = parseItineraryMetadata(record.metadata);
    if (itineraries.length > 0) {
      const validNonIgnored = itineraries
        .filter((it) => typeof it.price === 'number' && it.price > 0 && !isItineraryIgnored(it, rules))
        .sort((a, b) => a.price - b.price);

      if (validNonIgnored.length === 0) {
        continue;
      }

      projected.push({
        ...record,
        ...resolveCheckWinner(record, itineraries, validNonIgnored, flightContext?.trackedTarget),
        metadata: JSON.stringify(validNonIgnored),
      });
      continue;
    }

    if (
      isHistoryRecordDirectlyIgnored(
        record,
        rules,
        flightContext?.origin,
        flightContext?.destination
      )
    ) {
      continue;
    }

    projected.push(record);
  }

  return projected;
}