import { TrackedFlightLeg } from '@/types';
import { isMetroCode } from '@/utils/coLocations';

export function sanitizeSingleAirportCode(raw?: string | null): string {
  const firstToken = (raw || '').split(',')[0]?.trim().toUpperCase() || '';
  if (/^[A-Z]{3}$/.test(firstToken) && !isMetroCode(firstToken)) {
    return firstToken;
  }
  return '';
}

export function normalizeLegsChain(rawLegs: TrackedFlightLeg[]): TrackedFlightLeg[] {
  return rawLegs.map((leg, idx) => {
    const cleanPnr = (leg.pnr || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 10).toUpperCase();
    return {
      airline: (leg.airline || '').trim().toUpperCase(),
      bookingAirline: leg.bookingAirline ? leg.bookingAirline.trim().toUpperCase() : null,
      flightNumber: (leg.flightNumber || '').trim().replace(/\D/g, ''),
      origin:
        idx === 0
          ? (leg.origin || '').replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase()
          : (rawLegs[idx - 1]?.destination || leg.origin || '')
              .replace(/[^a-zA-Z]/g, '')
              .slice(0, 3)
              .toUpperCase(),
      destination: (leg.destination || '').replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase(),
      ...(cleanPnr ? { pnr: cleanPnr } : {}),
    };
  });
}

export function createInitialConnectingLegs(params: {
  airline: string;
  bookingAirline?: string | null;
  flightNumber: string;
  origin?: string | null;
  destination?: string | null;
}): TrackedFlightLeg[] {
  return normalizeLegsChain([
    {
      airline: params.airline,
      bookingAirline: params.bookingAirline || null,
      flightNumber: params.flightNumber.trim().replace(/\D/g, ''),
      origin: sanitizeSingleAirportCode(params.origin),
      destination: '',
    },
    {
      airline: '',
      bookingAirline: null,
      flightNumber: '',
      origin: '',
      destination: sanitizeSingleAirportCode(params.destination),
    },
  ]);
}

export function appendConnectingLeg(legs: TrackedFlightLeg[]): TrackedFlightLeg[] {
  if (legs.length < 2 || legs.length >= 4) return legs;
  const priorLast = legs[legs.length - 1];
  return normalizeLegsChain([
    ...legs,
    {
      airline: '',
      bookingAirline: null,
      flightNumber: '',
      origin: priorLast.destination || '',
      destination: '',
    },
  ]);
}

export function patchConnectingLeg(
  legs: TrackedFlightLeg[],
  index: number,
  patch: Partial<TrackedFlightLeg>
): TrackedFlightLeg[] {
  if (index < 0 || index >= legs.length) return legs;
  const next = legs.map((leg, i) => (i === index ? { ...leg, ...patch } : leg));
  if (patch.destination !== undefined && index + 1 < next.length) {
    next[index + 1] = { ...next[index + 1], origin: patch.destination };
  }
  if (patch.origin !== undefined && index > 0 && !next[index - 1].destination) {
    next[index - 1] = { ...next[index - 1], destination: patch.origin };
  }
  return normalizeLegsChain(next);
}

export function removeConnectingLegAt(
  legs: TrackedFlightLeg[],
  index: number
): TrackedFlightLeg[] {
  if (legs.length <= 2) return [];
  const filtered = legs.filter((_, i) => i !== index);
  for (let i = 0; i < filtered.length - 1; i++) {
    filtered[i + 1] = { ...filtered[i + 1], origin: filtered[i].destination };
  }
  return normalizeLegsChain(filtered);
}