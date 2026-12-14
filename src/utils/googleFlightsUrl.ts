import { resolveToAirportList } from './coLocations';
import { isPointsCurrency } from './format';

export interface GoogleFlightsUrlInput {
  tripType?: 'one_way' | 'round_trip' | null;
  origin?: string | string[] | null;
  destination?: string | string[] | null;
  departureDate: string;
  returnDate?: string | null;
  cabinClass?: string | null;
  fareTier?: string | null;
  currency?: string | null;
  passengers?: number | null;
}

export interface BuildGoogleFlightsUrlOptions {
  excludeBasicEconomy?: boolean;
  fallbackCurrency?: string | null;
}

function normalizeAirportCodes(input?: string | string[] | null): string[] {
  if (!input) return [];
  const rawList = Array.isArray(input) ? input : resolveToAirportList(input);
  const unique: string[] = [];
  for (const item of rawList) {
    const code = item.trim().toUpperCase();
    if (/^[A-Z]{3}$/.test(code) && !unique.includes(code)) {
      unique.push(code);
    }
  }
  return unique.slice(0, 8);
}

function encodeVarint(value: number): number[] {
  const bytes: number[] = [];
  let v = value >>> 0;
  while (v > 0x7f) {
    bytes.push((v & 0x7f) | 0x80);
    v >>>= 7;
  }
  bytes.push(v & 0x7f);
  return bytes;
}

// Protobuf wire types for Google Flights `tfs` URL payload encoding
const WIRE_TYPE_VARINT = 0;
const WIRE_TYPE_LENGTH_DELIMITED = 2;

// Google Flights `tfs` root message field numbers & enum values
const ROOT_FIELD_VERSION = 1;
const ROOT_FIELD_TRIP_TYPE = 2;
const ROOT_FIELD_FLIGHT_SLICE = 3;
const ROOT_FIELD_ADULT_PASSENGERS = 8;
const ROOT_FIELD_CABIN_CLASS = 9;
const ROOT_FIELD_SORT_OR_MODE = 19;
const ROOT_FIELD_EXCLUDE_BASIC_ECONOMY = 25;

const TFS_SCHEMA_VERSION = 28;
const TRIP_TYPE_ROUND_TRIP = 1;
const TRIP_TYPE_ONE_WAY = 2;
const DEFAULT_ADULT_COUNT = 1;
const DEFAULT_MODE_VALUE = 2;

// FlightSlice message field numbers
const SLICE_FIELD_DEPARTURE_DATE = 2;
const SLICE_FIELD_ORIGIN_AIRPORT = 13;
const SLICE_FIELD_DESTINATION_AIRPORT = 14;

// AirportLocation message field numbers
const AIRPORT_FIELD_TYPE = 1;
const AIRPORT_FIELD_IATA_CODE = 2;
const AIRPORT_TYPE_IATA = 1;

// Native Google Flights `tfu` token enabling "Economy (exclude Basic)" filter
const EXCLUDE_BASIC_TFU_TOKEN = 'EgYIABAAGAA';

function fieldVarint(fieldNumber: number, value: number): number[] {
  return [...encodeVarint((fieldNumber << 3) | WIRE_TYPE_VARINT), ...encodeVarint(value)];
}

function fieldBytes(fieldNumber: number, payload: number[]): number[] {
  return [
    ...encodeVarint((fieldNumber << 3) | WIRE_TYPE_LENGTH_DELIMITED),
    ...encodeVarint(payload.length),
    ...payload,
  ];
}

function fieldString(fieldNumber: number, text: string): number[] {
  const encoded = new TextEncoder().encode(text);
  return fieldBytes(fieldNumber, Array.from(encoded));
}

function encodeCabinEnum(cabin?: string | null): number {
  switch ((cabin || 'economy').toLowerCase()) {
    case 'premium_economy':
      return 2;
    case 'business':
      return 3;
    case 'first':
      return 4;
    case 'economy':
    default:
      return 1;
  }
}

function toBase64Url(bytes: number[]): string {
  const uint8 = new Uint8Array(bytes);
  let binary = '';
  for (let i = 0; i < uint8.length; i++) {
    binary += String.fromCharCode(uint8[i]);
  }
  const base64 =
    typeof btoa === 'function'
      ? btoa(binary)
      : Buffer.from(uint8).toString('base64');
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function resolveFiatCurrency(
  currency?: string | null,
  fallbackCurrency?: string | null
): string {
  const candidate = (currency || '').trim().toUpperCase();
  if (candidate && /^[A-Z]{3}$/.test(candidate) && !isPointsCurrency(candidate)) {
    return candidate;
  }
  const fallback = (fallbackCurrency || '').trim().toUpperCase();
  if (fallback && /^[A-Z]{3}$/.test(fallback) && !isPointsCurrency(fallback)) {
    return fallback;
  }
  return 'USD';
}

export function buildGoogleFlightsUrl(
  req: GoogleFlightsUrlInput,
  options?: BuildGoogleFlightsUrlOptions
): string {
  const originAirports = normalizeAirportCodes(req.origin);
  const destAirports = normalizeAirportCodes(req.destination);
  const departureDate = (req.departureDate || '').trim();
  const returnDate = (req.returnDate || '').trim();
  const isRoundTrip = req.tripType === 'round_trip' && Boolean(returnDate);

  if (originAirports.length === 0 || destAirports.length === 0 || !departureDate) {
    return 'https://www.google.com/travel/flights';
  }

  const normalizedCabin = (req.cabinClass || 'economy').toLowerCase();
  const normalizedTier = (req.fareTier || 'Standard').toLowerCase();
  const isBasicFare = normalizedTier === 'basic economy' || normalizedTier === 'basic';

  const excludeBasic =
    options?.excludeBasicEconomy ??
    (normalizedCabin === 'economy' && !isBasicFare);

  const flightSliceParts: number[] = [
    ...fieldString(SLICE_FIELD_DEPARTURE_DATE, departureDate),
  ];

  for (const originCode of originAirports) {
    flightSliceParts.push(
      ...fieldBytes(SLICE_FIELD_ORIGIN_AIRPORT, [
        ...fieldVarint(AIRPORT_FIELD_TYPE, AIRPORT_TYPE_IATA),
        ...fieldString(AIRPORT_FIELD_IATA_CODE, originCode),
      ])
    );
  }

  for (const destCode of destAirports) {
    flightSliceParts.push(
      ...fieldBytes(SLICE_FIELD_DESTINATION_AIRPORT, [
        ...fieldVarint(AIRPORT_FIELD_TYPE, AIRPORT_TYPE_IATA),
        ...fieldString(AIRPORT_FIELD_IATA_CODE, destCode),
      ])
    );
  }

  const adultCount =
    typeof req.passengers === 'number' && Number.isInteger(req.passengers)
      ? Math.min(9, Math.max(1, req.passengers))
      : DEFAULT_ADULT_COUNT;

  const passengerParts: number[] = [];
  for (let i = 0; i < adultCount; i++) {
    // Field 8 is a repeated PassengerType enum where 1 = Adult (one entry per traveler)
    passengerParts.push(...fieldVarint(ROOT_FIELD_ADULT_PASSENGERS, 1));
  }

  const returnSliceParts: number[] = [];
  if (isRoundTrip) {
    returnSliceParts.push(...fieldString(SLICE_FIELD_DEPARTURE_DATE, returnDate));
    for (const retOrigin of destAirports) {
      returnSliceParts.push(
        ...fieldBytes(SLICE_FIELD_ORIGIN_AIRPORT, [
          ...fieldVarint(AIRPORT_FIELD_TYPE, AIRPORT_TYPE_IATA),
          ...fieldString(AIRPORT_FIELD_IATA_CODE, retOrigin),
        ])
      );
    }
    for (const retDest of originAirports) {
      returnSliceParts.push(
        ...fieldBytes(SLICE_FIELD_DESTINATION_AIRPORT, [
          ...fieldVarint(AIRPORT_FIELD_TYPE, AIRPORT_TYPE_IATA),
          ...fieldString(AIRPORT_FIELD_IATA_CODE, retDest),
        ])
      );
    }
  }

  const rootParts: number[] = [
    ...fieldVarint(ROOT_FIELD_VERSION, TFS_SCHEMA_VERSION),
    ...fieldVarint(ROOT_FIELD_TRIP_TYPE, isRoundTrip ? TRIP_TYPE_ROUND_TRIP : TRIP_TYPE_ONE_WAY),
    ...fieldBytes(ROOT_FIELD_FLIGHT_SLICE, flightSliceParts),
    ...(isRoundTrip ? fieldBytes(ROOT_FIELD_FLIGHT_SLICE, returnSliceParts) : []),
    ...passengerParts,
    ...fieldVarint(ROOT_FIELD_CABIN_CLASS, encodeCabinEnum(normalizedCabin)),
  ];

  if (excludeBasic) {
    rootParts.push(...fieldVarint(ROOT_FIELD_EXCLUDE_BASIC_ECONOMY, 1));
  }

  rootParts.push(...fieldVarint(ROOT_FIELD_SORT_OR_MODE, DEFAULT_MODE_VALUE));

  const tfsToken = toBase64Url(rootParts);
  const url = new URL('https://www.google.com/travel/flights/search');
  url.searchParams.set('tfs', tfsToken);
  if (excludeBasic) {
    url.searchParams.set('tfu', EXCLUDE_BASIC_TFU_TOKEN);
  }
  url.searchParams.set('hl', 'en');
  url.searchParams.set('curr', resolveFiatCurrency(req.currency, options?.fallbackCurrency));

  return url.toString();
}