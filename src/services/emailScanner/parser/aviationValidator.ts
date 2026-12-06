import { airport, airline } from 'aviation-codes/validate';
import { ParsedFlightEmailEvent } from '../../../types';
import { isValidAirlineCode } from '../../../utils/airline';
import { MONTH_MAP, NON_AIRPORT_CODES, PNR_STOPWORDS } from './constants';

// Real 2-character IATA airline codes that frequently collide with common words, states, or tokens in prose.
// Only accepted when corroborated by the email's resolved carrier (e.g., sender domain or explicit airline name).
const AMBIGUOUS_AIRLINE_CODES = new Set([
  'AM', 'PM', 'IN', 'ON', 'AT', 'TO', 'OF', 'OR', 'IS', 'IT', 'BY',
  'US', 'UP', 'NO', 'SO', 'DO', 'GO', 'BE', 'WE', 'HE', 'ME', 'MY',
  'AN', 'IF', 'YT', 'TV', 'ID', 'OK', 'CA', 'NY', 'TX', 'FL', 'VA',
  'MD', 'DC', 'LA', 'CO', 'MA', 'PA', 'GA', 'OH', 'IL', 'MI', 'WA',
  'NJ', 'NC', 'SC', 'TN', 'AZ', 'NV', 'UT', 'OR', 'MN', 'WI', 'MO',
  'M1', 'A1', 'B1', 'C1', 'D1', 'E1', 'F1', 'G1', 'H1', 'S1', 'T1',
]);

// Real IATA airport codes that also appear as common English words in prose.
// Allowed when formatted with explicit route/parenthesis structure, blocked in bare proximity fallback.
const PROSE_AMBIGUOUS_AIRPORT_CODES = new Set([
  'MAN', 'SIN', 'CAN', 'MAD', 'FAT', 'FUN', 'BAR', 'BED', 'DAY',
  'FAR', 'GOT', 'HAM', 'HAS', 'HER', 'HOT', 'HOW', 'ICE', 'KEY',
  'LAW', 'LET', 'LOW', 'MAP', 'MEN', 'NEW', 'NOW', 'OIL', 'OLD',
  'ONE', 'OUT', 'PAY', 'PUT', 'RED', 'RUN', 'SAY', 'SEA', 'SET',
  'SUN', 'TAX', 'TOP', 'TRY', 'TWO', 'USE', 'WAY', 'WEB', 'YES',
]);

// Supplemental IATA airport codes not yet present in the static aviation-codes package
const SUPPLEMENTAL_IATA_AIRPORTS = new Set([
  'DJT',
]);

export function isValidIataAirport(
  code?: string | null,
  options?: { allowProseAmbiguous?: boolean }
): boolean {
  if (!code) return false;
  const upper = code.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(upper)) return false;
  if (NON_AIRPORT_CODES.has(upper)) return false;
  if (!options?.allowProseAmbiguous && PROSE_AMBIGUOUS_AIRPORT_CODES.has(upper)) {
    return false;
  }
  return SUPPLEMENTAL_IATA_AIRPORTS.has(upper) || airport.iata.is(upper);
}

export function isValidIataAirline(
  code?: string | null,
  resolvedCarrier?: string | null
): boolean {
  if (!code) return false;
  const upper = code.trim().toUpperCase();
  if (!isValidAirlineCode(upper)) return false;
  if (!airline.iata.is(upper)) return false;

  const normalizedResolved = (resolvedCarrier || '').trim().toUpperCase();
  if (AMBIGUOUS_AIRLINE_CODES.has(upper) && upper !== normalizedResolved) {
    return false;
  }
  return true;
}

export function isValidPnrCode(raw?: string | null): boolean {
  if (!raw || typeof raw !== 'string') return false;
  const code = raw.trim().toUpperCase();
  if (!/^(?=.*[A-Z])[A-Z0-9]{5,7}$/.test(code)) return false;
  if (PNR_STOPWORDS.has(code)) return false;
  if (MONTH_MAP[code.toLowerCase()]) return false;
  return true;
}

export function validateRequiredFlightFields(
  event: ParsedFlightEmailEvent
): { valid: boolean; missingFields: string[] } {
  const missingFields: string[] = [];

  const origin = (event.origin || '').trim().toUpperCase();
  const destination = (event.destination || '').trim().toUpperCase();
  const departureDate = (event.departureDate || '').trim();
  const carrier = (event.airline || '').trim().toUpperCase();
  const flightNumber = (event.flightNumber || '').trim();
  const pnr = (event.pnr || '').trim().toUpperCase();

  if (!isValidIataAirport(origin, { allowProseAmbiguous: true })) {
    missingFields.push('origin');
  }
  if (!isValidIataAirport(destination, { allowProseAmbiguous: true }) || destination === origin) {
    missingFields.push('destination');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(departureDate)) {
    missingFields.push('departureDate');
  }
  if (!isValidAirlineCode(carrier) || !airline.iata.is(carrier)) {
    missingFields.push('airline');
  }
  if (!/^\d{1,4}$/.test(flightNumber)) {
    missingFields.push('flightNumber');
  }
  if (!isValidPnrCode(pnr)) {
    missingFields.push('pnr');
  }

  return {
    valid: missingFields.length === 0,
    missingFields,
  };
}