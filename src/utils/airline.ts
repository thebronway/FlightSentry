export * from './airlineThemes';
import { AIRLINE_THEMES, AIRLINE_ALIASES } from './airlineThemes';
import { buildGoogleFlightsUrl } from './googleFlightsUrl';
import { getVisibleLatestItineraries } from './visibleItineraries';

export const INVALID_AIRLINE_CODES = new Set(['XX', 'UN']);
export const IATA_CARRIER_REGEX = /^(?=[A-Z0-9]*[A-Z])[A-Z0-9]{2}$/;

export function isValidAirlineCode(code?: string | null): boolean {
  if (!code) return false;
  const upper = code.trim().toUpperCase();
  if (INVALID_AIRLINE_CODES.has(upper)) return false;
  return IATA_CARRIER_REGEX.test(upper);
}

/**
 * Resolves a carrier code from a committed tag value or uncommitted draft text.
 * If `requireValid` is true, returns `''` when the resolved code is not a valid IATA carrier.
 */
export function resolveCarrierInput(
  committed?: string | null,
  draft?: string | null,
  options?: { flightNumber?: string; requireValid?: boolean }
): string {
  const cleanCommitted = (committed || '').trim().toUpperCase();
  if (cleanCommitted) {
    if (!options?.requireValid || isValidAirlineCode(cleanCommitted)) {
      return cleanCommitted;
    }
  }
  const rawDraft = (draft || '').trim();
  if (!rawDraft) return '';
  const norm = normalizeAirlineCode(rawDraft, options?.flightNumber);
  if (norm !== 'UN' && isValidAirlineCode(norm)) return norm;
  const upper = rawDraft.toUpperCase();
  if (options?.requireValid) {
    return isValidAirlineCode(upper) ? upper : '';
  }
  return upper;
}

export function normalizeAirlineCode(rawNameOrCode: string, rawFlightNum?: string): string {
  if (!rawNameOrCode && !rawFlightNum) return 'UN';

  // 1. Check if flight number string starts with a 2-character carrier code containing at least one letter (e.g. "DL 523", "B6 142", "6E 204")
  if (rawFlightNum) {
    const match = rawFlightNum.trim().match(/^((?:[A-Z]{2}|[A-Z]\d|\d[A-Z]))\s*\d+/i);
    if (match) {
      const prefix = match[1].toUpperCase();
      if (isValidAirlineCode(prefix)) return prefix;
    }
  }

  const input = (rawNameOrCode || '').trim();
  const upper = input.toUpperCase();

  // Explicitly reject unknown/placeholder IATA codes
  if (INVALID_AIRLINE_CODES.has(upper)) return 'UN';

  // 2. Check explicit common aliases and catchalls (e.g. SW -> WN, JB -> B6, DELTA -> DL)
  if (AIRLINE_ALIASES[upper] && isValidAirlineCode(AIRLINE_ALIASES[upper])) {
    return AIRLINE_ALIASES[upper];
  }

  // 3. Known official 2-character codes in the airline theme catalog
  if (AIRLINE_THEMES[upper] && isValidAirlineCode(upper)) return upper;

  // 4. Dynamic lookup derived from AIRLINE_THEMES and AIRLINE_ALIASES (longest match first)
  const lower = input.toLowerCase();
  if (lower.length >= 3) {
    const catalogCandidates: Array<{ term: string; code: string }> = [];
    for (const theme of Object.values(AIRLINE_THEMES)) {
      if (!isValidAirlineCode(theme.code)) continue;
      catalogCandidates.push({ term: theme.name.toLowerCase(), code: theme.code });
      catalogCandidates.push({ term: theme.shortName.toLowerCase(), code: theme.code });
    }
    for (const [alias, code] of Object.entries(AIRLINE_ALIASES)) {
      if (!isValidAirlineCode(code)) continue;
      catalogCandidates.push({ term: alias.toLowerCase(), code });
    }

    catalogCandidates.sort((a, b) => b.term.length - a.term.length);

    // Exact name/alias match first
    for (const candidate of catalogCandidates) {
      if (lower === candidate.term) {
        return candidate.code;
      }
    }

    // Substring match for descriptive strings (e.g. "Operated by Delta Air Lines")
    for (const candidate of catalogCandidates) {
      if (candidate.term.length >= 4 && lower.includes(candidate.term)) {
        return candidate.code;
      }
      if (candidate.term.length === 3) {
        const wordRegex = new RegExp(`\\b${candidate.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`);
        if (wordRegex.test(lower)) {
          return candidate.code;
        }
      }
    }
  }

  // 5. If already a valid 2-character IATA carrier code (not XX or UN)
  if (isValidAirlineCode(upper)) return upper;

  return 'UN';
}

function extractRegistrableDomainLabel(domain: string): string {
  const parts = domain.toLowerCase().split('.').filter(Boolean);
  if (parts.length < 2) return '';
  const last = parts[parts.length - 1];
  const secondLast = parts[parts.length - 2];
  if (last.length === 2 && /^(co|com|net|org|gov|ac)$/.test(secondLast) && parts.length >= 3) {
    return parts[parts.length - 3];
  }
  return secondLast;
}

export function resolveAirlineFromDomain(domain?: string | null): string | null {
  if (!domain) return null;
  const label = extractRegistrableDomainLabel(domain.trim());
  if (!label) return null;

  const upperLabel = label.toUpperCase();
  if (AIRLINE_THEMES[upperLabel] && isValidAirlineCode(upperLabel)) {
    return upperLabel;
  }
  if (AIRLINE_ALIASES[upperLabel] && isValidAirlineCode(AIRLINE_ALIASES[upperLabel])) {
    return AIRLINE_ALIASES[upperLabel];
  }

  const strippedLabel = label.replace(/^(?:fly|my|go)|(?:airlines|airways|air)$/g, '');
  if (strippedLabel.length >= 3) {
    const upperStripped = strippedLabel.toUpperCase();
    if (AIRLINE_ALIASES[upperStripped] && isValidAirlineCode(AIRLINE_ALIASES[upperStripped])) {
      return AIRLINE_ALIASES[upperStripped];
    }
  }

  const candidates: Array<{ compact: string; code: string }> = [];
  for (const theme of Object.values(AIRLINE_THEMES)) {
    if (!isValidAirlineCode(theme.code)) continue;
    candidates.push({
      compact: theme.name.toLowerCase().replace(/[^a-z0-9]/g, ''),
      code: theme.code,
    });
    candidates.push({
      compact: theme.shortName.toLowerCase().replace(/[^a-z0-9]/g, ''),
      code: theme.code,
    });
  }
  for (const [alias, code] of Object.entries(AIRLINE_ALIASES)) {
    const compact = alias.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (compact.length >= 4 && isValidAirlineCode(code)) {
      candidates.push({ compact, code });
    }
  }

  candidates.sort((a, b) => b.compact.length - a.compact.length);

  for (const c of candidates) {
    if (label === c.compact || (strippedLabel && strippedLabel === c.compact)) {
      return c.code;
    }
  }

  for (const c of candidates) {
    if (c.compact.length >= 5 && label.includes(c.compact)) {
      return c.code;
    }
  }

  return null;
}

let cachedCarrierTextPatterns: Array<{ pattern: RegExp; code: string; weight: number }> | null = null;

export function detectAirlineInText(text: string): string | null {
  if (!text) return null;
  if (!cachedCarrierTextPatterns) {
    const seenTerms = new Set<string>();
    const patterns: Array<{ pattern: RegExp; code: string; weight: number }> = [];

    const registerTerm = (term: string, code: string) => {
      const clean = term.trim();
      const lower = clean.toLowerCase();
      if (lower.length < 4 || seenTerms.has(lower) || !isValidAirlineCode(code)) {
        return;
      }
      seenTerms.add(lower);
      const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\s+/g, '\\s+');
      patterns.push({
        pattern: new RegExp(`\\b${escaped}\\b`, 'i'),
        code,
        weight: lower.length,
      });
    };

    for (const theme of Object.values(AIRLINE_THEMES)) {
      registerTerm(theme.name, theme.code);
      registerTerm(theme.shortName, theme.code);
    }
    for (const [alias, code] of Object.entries(AIRLINE_ALIASES)) {
      registerTerm(alias, code);
    }

    patterns.sort((a, b) => b.weight - a.weight);
    cachedCarrierTextPatterns = patterns;
  }

  for (const entry of cachedCarrierTextPatterns) {
    if (entry.pattern.test(text)) {
      return entry.code;
    }
  }
  return null;
}

export function cleanFlightNumber(rawFlightNumber: string, airlineCode?: string): string {
  let num = (rawFlightNumber || '').trim();
  if (!num) return '';

  if (airlineCode) {
    const prefixRegex = new RegExp(`^${airlineCode}\\s*`, 'i');
    num = num.replace(prefixRegex, '');
  }

  // Only strip a 2-character IATA carrier prefix if it contains letters (e.g. B6, F9, AA),
  // NEVER strip leading digits if the remaining flight number is pure numbers (e.g. 830, 2828).
  num = num.replace(/^(?:[A-Z]{2}|[A-Z]\d|\d[A-Z])\s*(?=\d)/i, '').trim();

  // Extract only the flight number digits
  const match = num.match(/\d+/);
  return match ? match[0] : num.trim();
}

export function getGoogleFlightsUrl(
  flight: {
    tripType?: 'one_way' | 'round_trip' | null;
    origin?: string | null;
    destination?: string | null;
    departureDate: string;
    returnDate?: string | null;
    returnOrigin?: string | null;
    returnDestination?: string | null;
    airline?: string | null;
    flightNumber?: string | null;
    cabinClass?: string | null;
    fareTier?: string | null;
    currency?: string | null;
    passengers?: number | null;
    searchMode?: string | null;
  },
  fallbackCurrency?: string | null
): string {
  return buildGoogleFlightsUrl(
    {
      tripType: flight.tripType,
      origin: flight.origin,
      destination: flight.destination,
      departureDate: flight.departureDate,
      returnDate: flight.returnDate,
      returnOrigin: flight.returnOrigin,
      returnDestination: flight.returnDestination,
      cabinClass: flight.cabinClass,
      fareTier: flight.fareTier,
      currency: flight.currency,
      passengers: flight.passengers,
    },
    { fallbackCurrency }
  );
}

export function getOperatingAirlines(flight: {
  searchMode?: string | null;
  flightNumber?: string | null;
  latestMetadata?: string | null;
  ignoredItineraries?: string | null;
  maxStops?: number | null;
  includedAirlines?: string | null;
  airline?: string | null;
}): string[] {
  if (flight.searchMode === 'FlightNumber' && flight.flightNumber) {
    return [];
  }
  const set = new Set<string>();
  const parsedItineraries = getVisibleLatestItineraries(flight);
  for (const it of parsedItineraries) {
    if (typeof it.airline === 'string' && it.airline.trim()) {
      set.add(it.airline.toUpperCase());
    }
  }
  if (set.size === 0 && flight.includedAirlines) {
    flight.includedAirlines.split(',').forEach(code => {
      const clean = code.trim().toUpperCase();
      if (clean) set.add(clean);
    });
  }
  if (set.size === 0 && flight.airline) {
    const upper = flight.airline.toUpperCase();
    if (upper !== 'POINTS' && upper !== 'MANUAL') {
      set.add(upper);
    }
  }
  return Array.from(set).sort();
}

export function getCurrentPriceAirline(flight: {
  searchMode?: string | null;
  flightNumber?: string | null;
  latestMetadata?: string | null;
  ignoredItineraries?: string | null;
  maxStops?: number | null;
  currentPrice: number;
  airline?: string | null;
}): { code: string; flightNumber: string | null } | null {
  const isFlightNumMode = flight.searchMode === 'FlightNumber' && flight.flightNumber;
  if (isFlightNumMode) {
    return { code: flight.airline || '', flightNumber: flight.flightNumber || null };
  }
  const parsed = getVisibleLatestItineraries(flight);
  if (parsed.length > 0) {
    const exactMatch = parsed.find((it) => it.price === flight.currentPrice && typeof it.airline === 'string' && it.airline);
    if (exactMatch) {
      return { code: exactMatch.airline.toUpperCase(), flightNumber: exactMatch.flightNumber || null };
    }
    const sortedByPrice = [...parsed]
      .filter((it) => typeof it.airline === 'string' && it.airline && typeof it.price === 'number')
      .sort((a, b) => a.price - b.price);
    if (sortedByPrice.length > 0) {
      return { code: sortedByPrice[0].airline.toUpperCase(), flightNumber: sortedByPrice[0].flightNumber || null };
    }
  }
  if (flight.airline) {
    const upper = flight.airline.toUpperCase();
    if (upper !== 'POINTS' && upper !== 'MANUAL') {
      return { code: upper, flightNumber: null };
    }
  }
  return null;
}