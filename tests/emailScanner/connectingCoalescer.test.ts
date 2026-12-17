import { describe, it, expect } from 'vitest';
import type { ParsedFlightEmailEvent } from '@/types';
import { coalesceConnectingEmailEvents } from '@/services/emailScanner/connectingCoalescer';
import { pairRoundTripEmailEvents } from '@/services/emailScanner/eventCorrelator';

describe('coalesceConnectingEmailEvents', () => {
  it('coalesces same-PNR connecting legs (DCA -> JFK -> LHR) into a single multi-leg booking preserving price and per-leg PNRs', () => {
    const leg1: ParsedFlightEmailEvent = {
      eventType: 'new_booking',
      pnr: 'AS9999',
      operatingPnr: 'AA1111',
      airline: 'AA',
      flightNumber: '452',
      origin: 'DCA',
      destination: 'JFK',
      departureDate: '2026-12-20',
      departureTime: '15:30',
      arrivalTime: '17:00',
      price: 22500,
      currency: 'Atmos Rewards points',
      isPoints: 1,
      taxesAmount: 25.6,
      taxesCurrency: 'USD',
      confidence: 'high',
      parserSource: 'heuristic',
    };

    const leg2: ParsedFlightEmailEvent = {
      eventType: 'new_booking',
      pnr: 'AS9999',
      operatingPnr: 'BA2222',
      airline: 'BA',
      flightNumber: '178',
      origin: 'JFK',
      destination: 'LHR',
      departureDate: '2026-12-20',
      departureTime: '19:45',
      arrivalTime: '07:55',
      price: null,
      currency: null,
      isPoints: 0,
      taxesAmount: null,
      taxesCurrency: null,
      confidence: 'high',
      parserSource: 'heuristic',
    };

    const result = coalesceConnectingEmailEvents([leg1, leg2]);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      pnr: 'AS9999',
      operatingPnr: 'AA1111',
      origin: 'DCA',
      destination: 'LHR',
      departureDate: '2026-12-20',
      departureTime: '15:30',
      arrivalTime: '07:55',
      airline: 'AA',
      flightNumber: '452',
      price: 22500,
      currency: 'Atmos Rewards points',
      isPoints: 1,
      taxesAmount: 25.6,
      taxesCurrency: 'USD',
    });
    expect(result[0].legs).toEqual([
      { airline: 'AA', flightNumber: '452', origin: 'DCA', destination: 'JFK', pnr: 'AA1111' },
      { airline: 'BA', flightNumber: '178', origin: 'JFK', destination: 'LHR', pnr: 'BA2222' },
    ]);
  });

  it('supports overnight layover connections and chains with round-trip pairing', () => {
    const out1: ParsedFlightEmailEvent = {
      eventType: 'new_booking',
      pnr: 'OVN123',
      airline: 'DL',
      flightNumber: '100',
      origin: 'DCA',
      destination: 'ATL',
      departureDate: '2026-12-20',
      departureTime: '21:15',
      arrivalTime: '23:10',
      price: 540,
      currency: 'USD',
      isPoints: 0,
      confidence: 'high',
      parserSource: 'heuristic',
    };
    const out2: ParsedFlightEmailEvent = {
      eventType: 'new_booking',
      pnr: 'OVN123',
      airline: 'DL',
      flightNumber: '200',
      origin: 'ATL',
      destination: 'LAX',
      departureDate: '2026-12-21',
      departureTime: '07:30',
      arrivalTime: '09:45',
      price: null,
      currency: null,
      isPoints: 0,
      confidence: 'high',
      parserSource: 'heuristic',
    };
    const ret1: ParsedFlightEmailEvent = {
      eventType: 'new_booking',
      pnr: 'OVN123',
      airline: 'DL',
      flightNumber: '300',
      origin: 'LAX',
      destination: 'MSP',
      departureDate: '2026-12-28',
      departureTime: '08:00',
      arrivalTime: '13:30',
      price: null,
      currency: null,
      isPoints: 0,
      confidence: 'high',
      parserSource: 'heuristic',
    };
    const ret2: ParsedFlightEmailEvent = {
      eventType: 'new_booking',
      pnr: 'OVN123',
      airline: 'DL',
      flightNumber: '400',
      origin: 'MSP',
      destination: 'DCA',
      departureDate: '2026-12-28',
      departureTime: '15:10',
      arrivalTime: '18:35',
      price: null,
      currency: null,
      isPoints: 0,
      confidence: 'high',
      parserSource: 'heuristic',
    };

    const coalesced = coalesceConnectingEmailEvents([out1, out2, ret1, ret2]);
    expect(coalesced).toHaveLength(2);
    expect(coalesced[0].origin).toBe('DCA');
    expect(coalesced[0].destination).toBe('LAX');
    expect(coalesced[0].legs).toHaveLength(2);
    expect(coalesced[1].origin).toBe('LAX');
    expect(coalesced[1].destination).toBe('DCA');
    expect(coalesced[1].legs).toHaveLength(2);

    const paired = pairRoundTripEmailEvents(coalesced);
    expect(paired).toHaveLength(1);
    expect(paired[0]).toMatchObject({
      tripType: 'round_trip',
      origin: 'DCA',
      destination: 'LAX',
      departureDate: '2026-12-20',
      returnDate: '2026-12-28',
      price: 540,
    });
    expect(paired[0].legs).toHaveLength(2);
    expect(paired[0].returnLegs).toHaveLength(2);
  });

  it('does not coalesce same-day turnaround round-trips (DCA -> JFK + JFK -> DCA)', () => {
    const out: ParsedFlightEmailEvent = {
      eventType: 'new_booking',
      pnr: 'DAY123',
      airline: 'DL',
      flightNumber: '10',
      origin: 'DCA',
      destination: 'JFK',
      departureDate: '2026-12-20',
      departureTime: '07:00',
      arrivalTime: '08:15',
      price: 210,
      currency: 'USD',
      confidence: 'high',
      parserSource: 'heuristic',
    };
    const ret: ParsedFlightEmailEvent = {
      eventType: 'new_booking',
      pnr: 'DAY123',
      airline: 'DL',
      flightNumber: '11',
      origin: 'JFK',
      destination: 'DCA',
      departureDate: '2026-12-20',
      departureTime: '18:00',
      arrivalTime: '19:15',
      price: null,
      currency: null,
      confidence: 'high',
      parserSource: 'heuristic',
    };

    const coalesced = coalesceConnectingEmailEvents([out, ret]);
    expect(coalesced).toHaveLength(2);
    const paired = pairRoundTripEmailEvents(coalesced);
    expect(paired).toHaveLength(1);
    expect(paired[0].tripType).toBe('round_trip');
  });
});