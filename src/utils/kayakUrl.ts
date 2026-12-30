import { isPointsCurrency } from './format';
import { normalizeAirportCodes, resolveReturnLinkAirports } from './googleFlightsUrl';

const MAX_AIRPORTS_PER_SIDE = 8;

export interface KayakFlightsUrlInput {
  tripType?: 'one_way' | 'round_trip' | null;
  origin?: string | string[] | null;
  destination?: string | string[] | null;
  departureDate: string;
  returnDate?: string | null;
  returnOrigin?: string | string[] | null;
  returnDestination?: string | string[] | null;
  cabinClass?: string | null;
  currency?: string | null;
  passengers?: number | null;
  carryOnBags?: number | null;
  checkedBags?: number | null;
  maxStops?: number | null;
}

export interface BuildKayakFlightsUrlOptions {
  fallbackCurrency?: string | null;
}

function mapKayakCabinSegment(cabin?: string | null): string {
  switch ((cabin || 'economy').toLowerCase()) {
    case 'premium_economy':
      return 'premium';
    case 'business':
      return 'business';
    case 'first':
      return 'first';
    case 'economy':
    default:
      return 'economy';
  }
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

export function buildKayakFlightsUrl(
  req: KayakFlightsUrlInput,
  options?: BuildKayakFlightsUrlOptions
): string {
  const originAirports = normalizeAirportCodes(req.origin);
  const destAirports = normalizeAirportCodes(req.destination);
  const departureDate = (req.departureDate || '').trim();
  const returnDate = (req.returnDate || '').trim();
  const isRoundTrip = req.tripType === 'round_trip' && Boolean(returnDate);

  if (originAirports.length === 0 || destAirports.length === 0 || !departureDate) {
    return 'https://www.kayak.com/flights';
  }

  const returnAirports = resolveReturnLinkAirports(originAirports, destAirports, req);
  const hasBags = (req.carryOnBags ?? 0) > 0 || (req.checkedBags ?? 0) > 0;
  // KAYAK ignores bags on multi-city searches, so trips with bags use a round trip covering both flights
  const roundTripOrigins = Array.from(new Set([...originAirports, ...returnAirports.destinations]));
  const roundTripDestinations = Array.from(new Set([...destAirports, ...returnAirports.origins]));
  const isCombinedRoundTrip =
    isRoundTrip &&
    returnAirports.isMultiCity &&
    hasBags &&
    roundTripOrigins.length <= MAX_AIRPORTS_PER_SIDE &&
    roundTripDestinations.length <= MAX_AIRPORTS_PER_SIDE;
  const originPart = (isCombinedRoundTrip ? roundTripOrigins : originAirports).join(',');
  const destPart = (isCombinedRoundTrip ? roundTripDestinations : destAirports).join(',');
  const returnPath = returnAirports.isMultiCity && !isCombinedRoundTrip
    ? `${returnAirports.origins.join(',')}-${returnAirports.destinations.join(',')}/${returnDate}`
    : returnDate;
  const datePath = isRoundTrip ? `${departureDate}/${returnPath}` : departureDate;
  const cabinSeg = mapKayakCabinSegment(req.cabinClass);
  const adults =
    typeof req.passengers === 'number' && Number.isFinite(req.passengers)
      ? Math.max(1, Math.min(9, Math.round(req.passengers)))
      : 1;
  const adultSeg = `${adults}adults`;

  const carryOnBags =
    typeof req.carryOnBags === 'number' && Number.isFinite(req.carryOnBags)
      ? Math.max(0, Math.min(1, Math.round(req.carryOnBags)))
      : 0;
  const checkedBags =
    typeof req.checkedBags === 'number' && Number.isFinite(req.checkedBags)
      ? Math.max(0, Math.min(2, Math.round(req.checkedBags)))
      : 0;

  const fsTokens: string[] = [];
  if (carryOnBags > 0) {
    fsTokens.push(`cfc=${carryOnBags}`);
  }
  if (checkedBags > 0) {
    fsTokens.push(`bfc=${checkedBags}`);
  }
  if (req.maxStops === 0) {
    fsTokens.push('stops=~0');
  } else if (req.maxStops === 1) {
    fsTokens.push('stops=~0,1');
  } else if (req.maxStops === 2) {
    fsTokens.push('stops=~0,1,2');
  }

  const url = new URL(
    `https://www.kayak.com/flights/${originPart}-${destPart}/${datePath}/${cabinSeg}/${adultSeg}`
  );
  url.searchParams.set('sort', 'price_a');
  if (fsTokens.length > 0) {
    url.searchParams.set('fs', fsTokens.join(';'));
  }

  const resolvedCurrency = resolveFiatCurrency(req.currency, options?.fallbackCurrency);
  if (resolvedCurrency && resolvedCurrency !== 'USD') {
    url.searchParams.set('curr', resolvedCurrency);
  }

  return url.toString();
}

export function getKayakFlightsUrl(
  flight: {
    tripType?: 'one_way' | 'round_trip' | null;
    origin?: string | null;
    destination?: string | null;
    departureDate: string;
    returnDate?: string | null;
    returnOrigin?: string | null;
    returnDestination?: string | null;
    cabinClass?: string | null;
    currency?: string | null;
    passengers?: number | null;
    carryOnBags?: number | null;
    checkedBags?: number | null;
    maxStops?: number | null;
  },
  fallbackCurrency?: string | null
): string {
  return buildKayakFlightsUrl(
    {
      tripType: flight.tripType,
      origin: flight.origin,
      destination: flight.destination,
      departureDate: flight.departureDate,
      returnDate: flight.returnDate,
      returnOrigin: flight.returnOrigin,
      returnDestination: flight.returnDestination,
      cabinClass: flight.cabinClass,
      currency: flight.currency,
      passengers: flight.passengers,
      carryOnBags: flight.carryOnBags,
      checkedBags: flight.checkedBags,
      maxStops: flight.maxStops,
    },
    { fallbackCurrency }
  );
}