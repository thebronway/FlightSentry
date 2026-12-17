import { ParsedFlightEmailEvent, TrackedFlightLeg } from '../../types';
import { isValidAirlineCode } from '../../utils/airline';

const MIN_LAYOVER_MINUTES = 20;
const MAX_LAYOVER_MINUTES = 24 * 60; // 24 hours (covers overnight connections)
const MAX_LEGS_PER_SLICE = 4;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const HHMM_TIME_REGEX = /^\d{2}:\d{2}$/;

function parseDateTimeUtcMs(dateStr?: string | null, timeStr?: string | null): number | null {
  if (!dateStr || !ISO_DATE_REGEX.test(dateStr)) return null;
  if (!timeStr || !HHMM_TIME_REGEX.test(timeStr)) return null;
  const ms = Date.parse(`${dateStr}T${timeStr}:00Z`);
  return Number.isNaN(ms) ? null : ms;
}

function parseDateDayDiff(dateA?: string | null, dateB?: string | null): number | null {
  if (!dateA || !dateB) return null;
  if (!ISO_DATE_REGEX.test(dateA) || !ISO_DATE_REGEX.test(dateB)) return null;
  const aMs = Date.parse(`${dateA}T00:00:00Z`);
  const bMs = Date.parse(`${dateB}T00:00:00Z`);
  if (Number.isNaN(aMs) || Number.isNaN(bMs)) return null;
  return Math.round((bMs - aMs) / (24 * 3600 * 1000));
}

function isRealisticLayover(
  prev: ParsedFlightEmailEvent,
  next: ParsedFlightEmailEvent
): boolean {
  const dayDiff = parseDateDayDiff(prev.departureDate, next.departureDate);
  if (dayDiff === null || dayDiff < 0 || dayDiff > 2) {
    return false;
  }

  const prevDepMs = parseDateTimeUtcMs(prev.departureDate, prev.departureTime);
  let prevArrMs = parseDateTimeUtcMs(prev.departureDate, prev.arrivalTime);
  const nextDepMs = parseDateTimeUtcMs(next.departureDate, next.departureTime);

  if (prevArrMs !== null && nextDepMs !== null) {
    // Handle overnight arrival on prev leg (e.g., departs 22:30, arrives 06:15 +1)
    if (prevDepMs !== null && prevArrMs < prevDepMs) {
      prevArrMs += 24 * 3600 * 1000;
    }
    const layoverMins = (nextDepMs - prevArrMs) / 60000;
    return layoverMins >= MIN_LAYOVER_MINUTES && layoverMins <= MAX_LAYOVER_MINUTES;
  }

  // Fallback when arrival or departure times are absent: same day or next-day overnight connection
  return dayDiff === 0 || dayDiff === 1;
}

function eventToTrackedLegs(ev: ParsedFlightEmailEvent): TrackedFlightLeg[] {
  if (Array.isArray(ev.legs) && ev.legs.length >= 2) {
    return ev.legs;
  }
  const airline = (ev.airline || '').trim().toUpperCase();
  const flightNumber = (ev.flightNumber || '').trim();
  const origin = (ev.origin || '').trim().toUpperCase();
  const destination = (ev.destination || '').trim().toUpperCase();
  if (!isValidAirlineCode(airline) || !flightNumber || !origin || !destination) {
    return [];
  }
  const legPnr =
    ev.operatingPnr && ev.operatingPnr.trim().toUpperCase() !== (ev.pnr || '').trim().toUpperCase()
      ? ev.operatingPnr.trim().toUpperCase()
      : null;

  return [
    {
      airline,
      flightNumber,
      origin,
      destination,
      ...(legPnr ? { pnr: legPnr } : {}),
    },
  ];
}

/**
 * Chains sequential one-way segments sharing a booking PNR into a single multi-leg
 * connecting itinerary whenever `prev.destination === next.origin` within a realistic
 * layover window (including overnight connections), preserving single-item pricing
 * and per-leg partner PNRs.
 *
 * Designed to run ahead of `pairRoundTripEmailEvents` so connecting outbound and
 * connecting return slices subsequently pair into a single round-trip booking.
 */
export function coalesceConnectingEmailEvents(
  events: ParsedFlightEmailEvent[]
): ParsedFlightEmailEvent[] {
  if (events.length < 2) return events;

  const consumed = new Set<number>();
  const coalesced: ParsedFlightEmailEvent[] = [];

  for (let i = 0; i < events.length; i++) {
    if (consumed.has(i)) continue;
    const seed = events[i];
    const seedPnr = (seed.pnr || '').trim().toUpperCase();

    if (
      !seedPnr ||
      seed.tripType === 'round_trip' ||
      !seed.origin ||
      !seed.destination ||
      !seed.departureDate
    ) {
      coalesced.push(seed);
      continue;
    }

    const chain: ParsedFlightEmailEvent[] = [seed];
    consumed.add(i);

    while (chain.length < MAX_LEGS_PER_SLICE) {
      const tail = chain[chain.length - 1];
      const chainOrigin = (chain[0].origin || '').trim().toUpperCase();
      const tailDest = (tail.destination || '').trim().toUpperCase();
      let nextIdx = -1;

      for (let j = i + 1; j < events.length; j++) {
        if (consumed.has(j)) continue;
        const candidate = events[j];
        if (candidate.tripType === 'round_trip') continue;
        if (candidate.eventType !== seed.eventType) continue;

        const candPnr = (candidate.pnr || '').trim().toUpperCase();
        if (!candPnr || candPnr !== seedPnr) continue;

        const candOrigin = (candidate.origin || '').trim().toUpperCase();
        const candDest = (candidate.destination || '').trim().toUpperCase();
        if (!candOrigin || !candDest || candOrigin !== tailDest) continue;

        // Do not merge a turnaround back to the initial origin (leave for round-trip pairing)
        if (candDest === chainOrigin) continue;

        // Prevent duplicate segment loops
        const alreadyVisitedDest = chain.some(
          (seg) => (seg.origin || '').trim().toUpperCase() === candDest
        );
        if (alreadyVisitedDest) continue;

        if (!isRealisticLayover(tail, candidate)) continue;

        nextIdx = j;
        break;
      }

      if (nextIdx === -1) break;
      consumed.add(nextIdx);
      chain.push(events[nextIdx]);
    }

    if (chain.length === 1) {
      coalesced.push(seed);
      continue;
    }

    const first = chain[0];
    const last = chain[chain.length - 1];
    const combinedLegs: TrackedFlightLeg[] = [];
    for (const seg of chain) {
      combinedLegs.push(...eventToTrackedLegs(seg));
    }

    const pricedSeg =
      chain.find((seg) => typeof seg.price === 'number' && seg.price > 0) ||
      chain.find((seg) => seg.isPoints === 1) ||
      first;
    const taxedSeg =
      chain.find((seg) => typeof seg.taxesAmount === 'number' && seg.taxesAmount > 0) ||
      pricedSeg;
    const firstOperatingPnr =
      chain.find((seg) => Boolean(seg.operatingPnr))?.operatingPnr ?? null;

    coalesced.push({
      ...first,
      origin: first.origin,
      destination: last.destination,
      departureDate: first.departureDate,
      departureTime: first.departureTime ?? null,
      arrivalTime: last.arrivalTime ?? null,
      airline: first.airline,
      flightNumber: first.flightNumber,
      operatingPnr: firstOperatingPnr,
      legs: combinedLegs.length >= 2 ? combinedLegs : null,
      cabinClass: first.cabinClass || last.cabinClass || null,
      fareTier: first.fareTier || last.fareTier || null,
      price: pricedSeg.price ?? null,
      nonFareExtrasAmount: pricedSeg.nonFareExtrasAmount ?? null,
      currency: pricedSeg.currency ?? null,
      isPoints: chain.some((seg) => seg.isPoints === 1) ? 1 : 0,
      taxesAmount: taxedSeg.taxesAmount ?? null,
      taxesCurrency: taxedSeg.taxesCurrency ?? null,
      confidence: chain.every((seg) => seg.confidence === 'high') ? 'high' : 'medium',
    });
  }

  return coalesced;
}