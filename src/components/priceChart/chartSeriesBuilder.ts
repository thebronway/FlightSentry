import { PriceHistory } from '@/types';
import { parseHistoryItineraries } from '@/utils/routeIntelligence';
import { getAirlineColor } from '@/utils/airline';
import { AirlineSeries, CarrierCheckSummary, PlottedDot } from './types';

export function buildCheckCarrierSummaries(
  sorted: PriceHistory[]
): Array<Record<string, CarrierCheckSummary>> {
  return sorted.map((h) => {
    const carrierMap: Record<string, CarrierCheckSummary> = {};
    const itineraries = parseHistoryItineraries(h);

    if (itineraries.length > 0) {
      itineraries.forEach((it) => {
        const code = (it.airline || '').toUpperCase();
        if (!code || typeof it.price !== 'number' || it.price <= 0) return;

        const depItem = {
          flightNumber: it.flightNumber || undefined,
          price: it.price,
          origin: it.origin || undefined,
          destination: it.destination || undefined,
          departureTime: it.departureTime || undefined,
          arrivalTime: it.arrivalTime || undefined,
          duration: it.duration || undefined,
          stops: it.stops,
          isNonstop: it.isNonstop,
        };

        if (!carrierMap[code]) {
          carrierMap[code] = {
            airline: code,
            price: it.price,
            flightNumber: it.flightNumber || undefined,
            origin: it.origin || undefined,
            destination: it.destination || undefined,
            departureTime: it.departureTime || undefined,
            flightCount: 1,
            departures: [depItem],
          };
        } else {
          carrierMap[code].flightCount += 1;
          if (!carrierMap[code].departures) carrierMap[code].departures = [];
          carrierMap[code].departures!.push(depItem);
          if (it.price < carrierMap[code].price) {
            carrierMap[code].price = it.price;
            carrierMap[code].flightNumber = it.flightNumber || carrierMap[code].flightNumber;
            carrierMap[code].origin = it.origin || carrierMap[code].origin;
            carrierMap[code].destination = it.destination || carrierMap[code].destination;
            carrierMap[code].departureTime = it.departureTime || carrierMap[code].departureTime;
          }
        }
      });

      Object.values(carrierMap).forEach((c) => {
        if (c.departures && c.departures.length > 1) {
          c.departures.sort((a, b) => a.price - b.price);
        }
      });
    } else if (h.airline) {
      const code = h.airline.toUpperCase();
      carrierMap[code] = {
        airline: code,
        price: h.price,
        flightNumber: h.flightNumber || undefined,
        flightCount: 1,
        departures: [{ flightNumber: h.flightNumber || undefined, price: h.price }],
      };
    }

    return carrierMap;
  });
}

export function computeTimeXCoords(
  sorted: PriceHistory[],
  padLeft: number,
  plotWidth: number,
  minGap = 32
): number[] {
  const minTime = sorted.length > 0 ? new Date(sorted[0].checkedAt).getTime() : 0;
  const maxTime = sorted.length > 0 ? new Date(sorted[sorted.length - 1].checkedAt).getTime() : 0;
  const timeSpan = maxTime - minTime;

  const xCoords: number[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const t = new Date(sorted[i].checkedAt).getTime();
    const rawX = padLeft + (timeSpan > 0 ? ((t - minTime) / timeSpan) * plotWidth : plotWidth / 2);
    if (i === 0) {
      xCoords.push(rawX);
    } else {
      xCoords.push(Math.max(rawX, xCoords[i - 1] + minGap));
    }
  }

  const maxX = xCoords[xCoords.length - 1] || padLeft;
  if (maxX > padLeft + plotWidth) {
    const totalShifted = maxX - padLeft;
    for (let i = 0; i < xCoords.length; i++) {
      xCoords[i] = padLeft + ((xCoords[i] - padLeft) / totalShifted) * plotWidth;
    }
  }

  return xCoords;
}

export function buildAirlineSeries(params: {
  allOperatingAirlines: string[];
  activeAirlines: Record<string, boolean>;
  sorted: PriceHistory[];
  checkCarrierSummaries: Array<Record<string, CarrierCheckSummary>>;
  xCoords: number[];
  getY: (price: number) => number;
}): AirlineSeries[] {
  const { allOperatingAirlines, activeAirlines, sorted, checkCarrierSummaries, xCoords, getY } = params;

  return allOperatingAirlines
    .filter((code) => activeAirlines[code])
    .map((code) => {
      const points: { x: number; y: number; price: number; checkIdx: number }[] = [];
      sorted.forEach((_, idx) => {
        const summary = checkCarrierSummaries[idx][code];
        if (summary) {
          points.push({
            x: xCoords[idx],
            y: getY(summary.price),
            price: summary.price,
            checkIdx: idx,
          });
        }
      });

      const pathString = points
        .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
        .join(' ');

      return {
        airline: code,
        color: getAirlineColor(code),
        points,
        pathString,
      };
    });
}

export function buildPlottedDots(params: {
  sorted: PriceHistory[];
  xCoords: number[];
  checkCarrierSummaries: Array<Record<string, CarrierCheckSummary>>;
  isMultiAirlineMode: boolean;
  activeAirlines: Record<string, boolean>;
  getY: (price: number) => number;
}): PlottedDot[] {
  const { sorted, xCoords, checkCarrierSummaries, isMultiAirlineMode, activeAirlines, getY } = params;
  const plottedDots: PlottedDot[] = [];
  const dotSpacing = 14;

  sorted.forEach((record, checkIdx) => {
    const nominalX = xCoords[checkIdx];
    const summaries = checkCarrierSummaries[checkIdx];

    const candidates = isMultiAirlineMode
      ? Object.values(summaries).filter((s) => activeAirlines[s.airline])
      : [
          {
            airline: record.airline || 'FL',
            price: record.price,
            flightNumber: record.flightNumber || undefined,
            departureTime: undefined,
            flightCount: 1,
          },
        ];

    const priceBuckets: Record<number, CarrierCheckSummary[]> = {};
    candidates.forEach((s) => {
      if (!priceBuckets[s.price]) priceBuckets[s.price] = [];
      priceBuckets[s.price].push(s);
    });

    Object.entries(priceBuckets).forEach(([priceStr, group]) => {
      const price = Number(priceStr);
      const nominalY = getY(price);
      const count = group.length;

      group.forEach((carrier, j) => {
        const xOffset = count > 1 ? (j - (count - 1) / 2) * dotSpacing : 0;
        plottedDots.push({
          id: `${carrier.airline}-${checkIdx}`,
          checkIdx,
          airline: carrier.airline,
          price: carrier.price,
          flightNumber: carrier.flightNumber,
          departureTime: carrier.departureTime,
          flightCount: carrier.flightCount,
          nominalX,
          nominalY,
          x: nominalX + xOffset,
          y: nominalY,
          color: getAirlineColor(carrier.airline),
          isFloor: carrier.price === record.price,
        });
      });
    });
  });

  return plottedDots;
}