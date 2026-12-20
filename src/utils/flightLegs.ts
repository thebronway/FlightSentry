import { Flight, TrackedFlightLeg } from '@/types';
import { cleanFlightNumber, isValidAirlineCode, normalizeAirlineCode } from './airline';

export function normalizeSingleTrackedLeg(raw: Partial<TrackedFlightLeg>): TrackedFlightLeg | null {
  const rawAirline = (raw.airline || '').trim().toUpperCase();
  const normalizedCarrier = isValidAirlineCode(rawAirline)
    ? rawAirline
    : normalizeAirlineCode(rawAirline, raw.flightNumber);
  const flightNumber = cleanFlightNumber(raw.flightNumber || '', normalizedCarrier);
  const origin = (raw.origin || '').trim().toUpperCase();
  const destination = (raw.destination || '').trim().toUpperCase();

  if (
    !isValidAirlineCode(normalizedCarrier) ||
    !flightNumber ||
    !/^[A-Z]{3}$/.test(origin) ||
    !/^[A-Z]{3}$/.test(destination) ||
    origin === destination
  ) {
    return null;
  }

  const rawBooking = (raw.bookingAirline || '').trim().toUpperCase();
  const bookingAirline = rawBooking && isValidAirlineCode(rawBooking) ? rawBooking : null;
  const rawPnr = (raw.pnr || '').trim().toUpperCase();
  const pnr = rawPnr && /^[A-Z0-9]{5,10}$/.test(rawPnr) ? rawPnr : null;

  return {
    airline: normalizedCarrier,
    bookingAirline,
    flightNumber,
    origin,
    destination,
    ...(pnr ? { pnr } : {}),
  };
}

export function parseFlightLegs(
  rawLegs?: string | TrackedFlightLeg[] | null
): TrackedFlightLeg[] {
  if (!rawLegs) return [];
  let parsed: unknown = rawLegs;
  if (typeof rawLegs === 'string') {
    const trimmed = rawLegs.trim();
    if (!trimmed) return [];
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return [];
    }
  }

  if (!Array.isArray(parsed) || parsed.length < 2) {
    return [];
  }

  const legs: TrackedFlightLeg[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== 'object') return [];
    const normalized = normalizeSingleTrackedLeg(item as Partial<TrackedFlightLeg>);
    if (!normalized) return [];
    legs.push(normalized);
  }

  for (let i = 0; i < legs.length - 1; i++) {
    if (legs[i].destination !== legs[i + 1].origin) {
      return [];
    }
  }

  return legs.length >= 2 ? legs : [];
}

export function serializeFlightLegs(
  rawLegs?: string | TrackedFlightLeg[] | null
): string | null {
  const legs = parseFlightLegs(rawLegs);
  return legs.length >= 2 ? JSON.stringify(legs) : null;
}

export function getLayoverAirports(legs: TrackedFlightLeg[]): string[] {
  if (legs.length < 2) return [];
  return legs.slice(0, -1).map((leg) => leg.destination);
}

export function getLegUniqueCarriers(legs: TrackedFlightLeg[]): string[] {
  const unique: string[] = [];
  for (const leg of legs) {
    if (leg.airline && !unique.includes(leg.airline)) {
      unique.push(leg.airline);
    }
  }
  return unique;
}

/** Airlines of a specific flight, including the return flight of a round trip. */
export function getTrackedFlightCarriers(
  flight: Pick<
    Flight,
    'airline' | 'flightNumber' | 'legs' | 'tripType' | 'returnAirline' | 'returnFlightNumber' | 'returnLegs'
  >
): string[] {
  const getCarriers = (airline?: string | null, flightNumber?: string | null, legs?: string | null) => {
    const trackedLegs = parseFlightLegs(legs);
    if (trackedLegs.length >= 2) return getLegUniqueCarriers(trackedLegs);
    const code = airline ? normalizeAirlineCode(airline, flightNumber || undefined) : '';
    return code && code !== 'UN' ? [code] : [];
  };
  const outbound = getCarriers(flight.airline, flight.flightNumber, flight.legs);
  // Without a known outbound airline, filtering by the return airline alone would hide the outbound flight
  if (outbound.length === 0 || flight.tripType !== 'round_trip') return outbound;
  const inbound = getCarriers(flight.returnAirline, flight.returnFlightNumber, flight.returnLegs);
  return Array.from(new Set([...outbound, ...inbound]));
}

export function deriveOperatingPnrFromLegs(
  outboundLegs?: TrackedFlightLeg[] | null,
  returnLegs?: TrackedFlightLeg[] | null,
  primaryPnr?: string | null
): string | null {
  const cleanPrimary = (primaryPnr || '').trim().toUpperCase();
  for (const leg of [...(outboundLegs || []), ...(returnLegs || [])]) {
    const candidate = (leg.pnr || '').trim().toUpperCase();
    if (candidate && /^[A-Z0-9]{5,10}$/.test(candidate) && candidate !== cleanPrimary) {
      return candidate;
    }
  }
  return null;
}

export function getAdditionalDistinctLegPnrs(
  outboundLegs?: TrackedFlightLeg[] | null,
  returnLegs?: TrackedFlightLeg[] | null,
  primaryPnr?: string | null,
  operatingPnr?: string | null
): string[] {
  const excluded = new Set(
    [primaryPnr, operatingPnr]
      .map((p) => (p || '').trim().toUpperCase())
      .filter(Boolean)
  );
  const seen = new Set<string>();
  const entries: string[] = [];
  for (const leg of [...(outboundLegs || []), ...(returnLegs || [])]) {
    const p = (leg.pnr || '').trim().toUpperCase();
    if (!p || excluded.has(p)) continue;
    const label = `${leg.airline} ${p}`;
    if (!seen.has(label)) {
      seen.add(label);
      entries.push(label);
    }
  }
  return entries;
}

export function matchesCodeshareDesignator(
  codeshares: string[] | null | undefined,
  targetAirline: string,
  targetFlightNumber: string
): boolean {
  if (!Array.isArray(codeshares) || codeshares.length === 0) return false;
  const cleanTargetNum = cleanFlightNumber(targetFlightNumber || '', targetAirline || undefined);
  if (!cleanTargetNum) return false;
  const hasTargetAirline = Boolean(targetAirline && targetAirline !== 'UN');

  return codeshares.some((raw) => {
    if (typeof raw !== 'string' || !raw.trim()) return false;
    const tokens = raw
      .split(/[/+,;|]+/)
      .map((t) => t.trim())
      .filter(Boolean);
    return tokens.some((token) => {
      const csCode = normalizeAirlineCode('', token);
      const csNum = cleanFlightNumber(token, csCode !== 'UN' ? csCode : undefined);
      if (!csNum || csNum !== cleanTargetNum) return false;
      return hasTargetAirline ? csCode === targetAirline : true;
    });
  });
}

export function matchesTrackedFlightLegs(
  itinerarySegments: Array<{
    airline: string;
    flightNumber: string;
    origin?: string;
    destination?: string;
  }>,
  trackedLegs: TrackedFlightLeg[],
  itineraryCodeshares?: string[] | null
): boolean {
  if (trackedLegs.length < 2 || itinerarySegments.length !== trackedLegs.length) {
    return false;
  }

  for (let i = 0; i < trackedLegs.length; i++) {
    const expected = trackedLegs[i];
    const actual = itinerarySegments[i];

    const actualCode = normalizeAirlineCode(actual.airline || '', actual.flightNumber);
    const actualNum = cleanFlightNumber(actual.flightNumber || '', actualCode);
    const expectedNum = cleanFlightNumber(expected.flightNumber, expected.airline);

    const primaryMatch = actualCode === expected.airline && actualNum === expectedNum;
    const codeshareMatch =
      !primaryMatch && matchesCodeshareDesignator(itineraryCodeshares, expected.airline, expectedNum);

    if (!primaryMatch && !codeshareMatch) {
      return false;
    }

    const actualOrig = (actual.origin || '').trim().toUpperCase();
    const actualDest = (actual.destination || '').trim().toUpperCase();
    if (actualOrig.length === 3 && actualOrig !== expected.origin) {
      return false;
    }
    if (actualDest.length === 3 && actualDest !== expected.destination) {
      return false;
    }
  }

  return true;
}