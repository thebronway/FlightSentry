import { describe, it, expect, vi, afterEach } from 'vitest';
import type { Settings } from '@/types';
import { parsePointsCurrencies, isBookedFlight, parseItineraryMetadata, parseMetadataObject } from '@/utils/flightHelpers';
import { getOrderedProviders, normalizeStrategyOrder, diffSettingsPatch, areSettingsShallowEqual } from '@/utils/settingsHelpers';
import { parseContentDispositionFilename, parsePositiveIntParam, parseSearchTokenHeader } from '@/utils/httpHeaders';
import { cleanDisplayTime, formatScheduleTime, normalizeScheduleTime } from '@/utils/scheduleTime';
import { parseTimeMinutes } from '@/utils/routeIntelligence/itineraryFilter';
import { mapGoogleFlightsOptions, extractGoogleFlightsPrice } from '@/services/providers/googleFlightsJsonMapper';
import { postJsonWebhook } from '@/services/notifications/channels/sharedWebhook';

describe('shared v1.0.21 utilities', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('parses pointsCurrencies and evaluates isBookedFlight consistently', () => {
    expect(parsePointsCurrencies('["AAdvantage miles", " TrueBlue points ", ""]')).toEqual([
      'AAdvantage miles',
      'TrueBlue points',
    ]);
    expect(parsePointsCurrencies('invalid-json')).toEqual([]);
    expect(isBookedFlight({ status: 'Booked', wasBooked: 0 })).toBe(true);
    expect(isBookedFlight({ status: 'Watching', wasBooked: 1 })).toBe(false);
    expect(isBookedFlight({ status: 'Past', wasBooked: 1 })).toBe(true);
    expect(isBookedFlight({ status: 'Past', wasBooked: 0 })).toBe(false);
  });

  it('guards malformed or wrong-shape JSON metadata payloads', () => {
    expect(parseItineraryMetadata('[{"airline":"DL","price":200}, "bad", null, []]')).toHaveLength(1);
    expect(parseItineraryMetadata('{"not":"an-array"}')).toEqual([]);
    expect(parseMetadataObject('{"milestone":"Rebooked Flight"}')).toEqual({
      milestone: 'Rebooked Flight',
    });
    expect(parseMetadataObject('[{"a":1}]')).toBeNull();
  });

  it('normalizes provider strategy order and diffs writable settings patches', () => {
    expect(getOrderedProviders('openfarescraper, invalid, serpapi')).toEqual([
      'openfarescraper',
      'serpapi',
      'searchapi',
    ]);
    expect(normalizeStrategyOrder('searchapi')).toBe('searchapi,serpapi,openfarescraper');

    const prev = { id: 1, currency: 'USD', globalPause: 0, hasSerpApiKey: true } as unknown as Settings;
    const next = { id: 1, currency: 'EUR', globalPause: 0, hasSerpApiKey: false } as unknown as Settings;
    expect(diffSettingsPatch(prev, next)).toEqual({ currency: 'EUR' });
    expect(areSettingsShallowEqual(prev, { ...prev })).toBe(true);
    expect(areSettingsShallowEqual(prev, next)).toBe(false);
  });

  it('strictly validates positive int path params and X-Search-Token headers', () => {
    expect(parsePositiveIntParam('42')).toBe(42);
    expect(parsePositiveIntParam('0')).toBeNull();
    expect(parsePositiveIntParam('-5')).toBeNull();
    expect(parsePositiveIntParam('12abc')).toBeNull();

    expect(parseSearchTokenHeader('client-1733270000-abc123')).toBe('client-1733270000-abc123');
    expect(parseSearchTokenHeader('short')).toBeNull();
    expect(parseSearchTokenHeader('bad token with spaces')).toBeNull();
  });

  it('maps Google Flights JSON options for both SerpAPI and SearchApi.io date/time modes', () => {
    expect(extractGoogleFlightsPrice('$349')).toBe(349);
    const rawOptions = [
      {
        price: 310,
        total_duration: 330,
        layovers: [{ duration: 75 }],
        flights: [
          {
            airline: 'Delta',
            flight_number: 'DL 100',
            departure_airport: { id: 'DCA', date: '2026-12-20', time: '08:00' },
            arrival_airport: { id: 'ATL', date: '2026-12-20', time: '09:50' },
            duration: 110,
          },
          {
            airline: 'Delta',
            flight_number: 'DL 200',
            departure_airport: { id: 'ATL', date: '2026-12-20', time: '11:05' },
            arrival_airport: { id: 'LAX', date: '2026-12-20', time: '13:30' },
            duration: 145,
          },
        ],
      },
    ];

    const mapped = mapGoogleFlightsOptions(rawOptions, {
      combineAirportDateAndTime: true,
      fallbackDepartureDate: '2026-12-20',
    });

    expect(mapped).toHaveLength(1);
    expect(mapped[0]).toMatchObject({
      airline: 'DL',
      flightNumber: '100',
      origin: 'DCA',
      destination: 'LAX',
      price: 310,
      stops: 1,
      isNonstop: false,
      layoverAirports: ['ATL'],
      maxLayoverMinutes: 75,
      departureTime: '2026-12-20 08:00',
      arrivalTime: '2026-12-20 13:30',
    });

    const multiPax = mapGoogleFlightsOptions([{ ...rawOptions[0], price: 930 }], {
      combineAirportDateAndTime: true,
      fallbackDepartureDate: '2026-12-20',
      passengers: 3,
    });
    expect(multiPax[0].price).toBe(310);
    expect(multiPax[0].totalPrice).toBe(930);
  });

  it('strips HTML error pages cleanly in postJsonWebhook', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('<!DOCTYPE html><html><body>Bad Gateway</body></html>', {
        status: 502,
        statusText: 'Bad Gateway',
      })
    );

    const res = await postJsonWebhook('https://discord.com/api/webhooks/1/2', { ok: true }, {
      label: 'Discord',
    });

    expect(res.success).toBe(false);
    expect(res.error).toBe('Discord HTTP 502: Bad Gateway');

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('<div>Proxy Error</div>', {
        status: 503,
        statusText: 'Service Unavailable',
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      })
    );

    const htmlHeaderRes = await postJsonWebhook('https://discord.com/api/webhooks/1/2', { ok: true }, {
      label: 'Discord',
    });
    expect(htmlHeaderRes.success).toBe(false);
    expect(htmlHeaderRes.error).toBe('Discord HTTP 503: Service Unavailable');
  });

  it('parses quoted, unquoted, and RFC 5987 Content-Disposition filenames safely', () => {
    expect(
      parseContentDispositionFilename('attachment; filename="flightsentry-backup-v1.0.35-2026-12-12.json"')
    ).toBe('flightsentry-backup-v1.0.35-2026-12-12.json');
    expect(
      parseContentDispositionFilename('attachment; filename=snapshot.db')
    ).toBe('snapshot.db');
    expect(
      parseContentDispositionFilename("attachment; filename*=UTF-8''my%20backup%202026.json")
    ).toBe('my backup 2026.json');
    expect(
      parseContentDispositionFilename('attachment; filename="../../etc/passwd"')
    ).toBe('passwd');
    expect(parseContentDispositionFilename('')).toBeNull();
  });

  it('parses 12h, 24h, and ISO timestamps consistently across scheduleTime and itineraryFilter', () => {
    expect(normalizeScheduleTime('2026-12-20T08:15:00-05:00')).toBe('08:15');
    expect(normalizeScheduleTime('2026-12-20 2:30 PM')).toBe('14:30');
    expect(normalizeScheduleTime('12:05 AM')).toBe('00:05');

    expect(cleanDisplayTime('2026-12-20 14:30')).toBe('2:30 PM');
    expect(cleanDisplayTime('00:05')).toBe('12:05 AM');
    expect(formatScheduleTime('2:30 PM', '24h')).toBe('14:30');

    expect(parseTimeMinutes('2026-12-20 22:30')).toBe(22 * 60 + 30);
    expect(parseTimeMinutes('2:30 PM')).toBe(14 * 60 + 30);
    expect(parseTimeMinutes('12:00 AM')).toBe(0);
    expect(parseTimeMinutes('invalid')).toBeNull();
  });
});