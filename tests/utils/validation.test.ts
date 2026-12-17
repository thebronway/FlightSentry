import { describe, it, expect } from 'vitest';
import { emailQueueItemEditSchema, flightSchema, manualPriceEntrySchema, publicFlightConvertSchema, publicFlightRebookSchema, settingsPatchSchema } from '@/utils/validation';

describe('Zod validation schemas', () => {
  describe('flightSchema', () => {
    it('accepts a valid FlightNumber watch and rejects invalid carrier codes', () => {
      const valid = flightSchema.safeParse({
        searchMode: 'FlightNumber',
        origin: 'DCA',
        destination: 'LAX',
        departureDate: '2026-12-20',
        airline: 'DL',
        flightNumber: '452',
      });
      expect(valid.success).toBe(true);

      const invalidCarrier = flightSchema.safeParse({
        searchMode: 'FlightNumber',
        origin: 'DCA',
        destination: 'LAX',
        departureDate: '2026-12-20',
        airline: 'XX',
        flightNumber: '452',
      });
      expect(invalidCarrier.success).toBe(false);
    });

    it('blocks metro codes in FlightNumber mode unless monitorRouteAlternatives is 1', () => {
      const blocked = flightSchema.safeParse({
        searchMode: 'FlightNumber',
        origin: 'WAS',
        destination: 'LAX',
        departureDate: '2026-12-20',
        airline: 'UA',
        flightNumber: '100',
        monitorRouteAlternatives: 0,
      });
      expect(blocked.success).toBe(false);

      const allowed = flightSchema.safeParse({
        searchMode: 'FlightNumber',
        origin: 'WAS',
        destination: 'LAX',
        departureDate: '2026-12-20',
        airline: 'UA',
        flightNumber: '100',
        monitorRouteAlternatives: 1,
      });
      expect(allowed.success).toBe(true);
    });

    it('blocks comma-separated regional clusters in FlightNumber mode unless monitorRouteAlternatives is 1', () => {
      const blocked = flightSchema.safeParse({
        searchMode: 'FlightNumber',
        origin: 'WAS',
        destination: 'SFO, OAK, SJC',
        departureDate: '2026-12-20',
        airline: 'UA',
        flightNumber: '2862',
        monitorRouteAlternatives: 0,
      });
      expect(blocked.success).toBe(false);

      const allowed = flightSchema.safeParse({
        searchMode: 'FlightNumber',
        origin: 'WAS',
        destination: 'SFO, OAK, SJC',
        departureDate: '2026-12-20',
        airline: 'UA',
        flightNumber: '2862',
        monitorRouteAlternatives: 1,
      });
      expect(allowed.success).toBe(true);
    });

    it('enforces starting baseline > 0 for watched Points/Manual flights', () => {
      const missingBaseline = flightSchema.safeParse({
        searchMode: 'FlightNumber',
        origin: 'JFK',
        destination: 'LAX',
        departureDate: '2026-12-20',
        airline: 'B6',
        flightNumber: '123',
        currency: 'PTS',
        isManual: 1,
      });
      expect(missingBaseline.success).toBe(false);

      const withBaseline = flightSchema.safeParse({
        searchMode: 'FlightNumber',
        origin: 'JFK',
        destination: 'LAX',
        departureDate: '2026-12-20',
        airline: 'B6',
        flightNumber: '123',
        currency: 'PTS',
        isManual: 1,
        baselinePrice: 15000,
      });
      expect(withBaseline.success).toBe(true);
    });

    it('validates multi-leg connecting chain continuity', () => {
      const validLegs = flightSchema.safeParse({
        searchMode: 'FlightNumber',
        departureDate: '2026-12-20',
        legs: [
          { airline: 'DL', flightNumber: '100', origin: 'DCA', destination: 'ATL' },
          { airline: 'DL', flightNumber: '200', origin: 'ATL', destination: 'LAX' },
        ],
      });
      expect(validLegs.success).toBe(true);

      const brokenChain = flightSchema.safeParse({
        searchMode: 'FlightNumber',
        departureDate: '2026-12-20',
        legs: [
          { airline: 'DL', flightNumber: '100', origin: 'DCA', destination: 'ATL' },
          { airline: 'DL', flightNumber: '200', origin: 'ORD', destination: 'LAX' },
        ],
      });
      expect(brokenChain.success).toBe(false);
    });

    it('validates passengers (1-9), carryOnBags (0-1), checkedBags (0-2), and estimateStandardWithBag bounds', () => {
      const valid = flightSchema.safeParse({
        searchMode: 'Route',
        origin: 'JFK',
        destination: 'LHR',
        departureDate: '2026-12-20',
        passengers: 4,
        carryOnBags: 1,
        checkedBags: 2,
        estimateStandardWithBag: 0,
      });
      expect(valid.success).toBe(true);

      expect(
        flightSchema.safeParse({
          searchMode: 'Route',
          origin: 'JFK',
          destination: 'LHR',
          departureDate: '2026-12-20',
          passengers: 10,
        }).success
      ).toBe(false);

      expect(
        flightSchema.safeParse({
          searchMode: 'Route',
          origin: 'JFK',
          destination: 'LHR',
          departureDate: '2026-12-20',
          carryOnBags: 2,
        }).success
      ).toBe(false);

      expect(
        flightSchema.safeParse({
          searchMode: 'Route',
          origin: 'JFK',
          destination: 'LHR',
          departureDate: '2026-12-20',
          checkedBags: 3,
        }).success
      ).toBe(false);
    });

    it('validates totalPaid and nonFareExtrasAmount across booked flight, convert, rebook, and email queue schemas', () => {
      expect(
        flightSchema.safeParse({
          searchMode: 'FlightNumber',
          origin: 'DCA',
          destination: 'LAX',
          departureDate: '2026-12-20',
          airline: 'DL',
          flightNumber: '452',
          totalPaid: 410,
          nonFareExtrasAmount: 60,
          purchaseInputScale: 'per_person',
        }).success
      ).toBe(true);

      // Rejects nonFareExtrasAmount >= totalPaid
      expect(
        flightSchema.safeParse({
          searchMode: 'FlightNumber',
          origin: 'DCA',
          destination: 'LAX',
          departureDate: '2026-12-20',
          airline: 'DL',
          flightNumber: '452',
          totalPaid: 350,
          nonFareExtrasAmount: 350,
        }).success
      ).toBe(false);

      expect(
        publicFlightConvertSchema.safeParse({
          targetMode: 'booked',
          airline: 'DL',
          flightNumber: '452',
          totalPaid: 820,
          nonFareExtrasAmount: 120,
          purchaseInputScale: 'group_total',
        }).success
      ).toBe(true);

      expect(
        publicFlightConvertSchema.safeParse({
          targetMode: 'booked',
          airline: 'DL',
          flightNumber: '452',
          totalPaid: 300,
          nonFareExtrasAmount: 320,
        }).success
      ).toBe(false);

      expect(
        publicFlightRebookSchema.safeParse({
          totalPaid: 330,
          nonFareExtrasAmount: 40,
        }).success
      ).toBe(true);

      expect(
        publicFlightRebookSchema.safeParse({
          totalPaid: 300,
          nonFareExtrasAmount: 300,
        }).success
      ).toBe(false);

      expect(
        manualPriceEntrySchema.safeParse({
          totalPaid: 340,
          nonFareExtrasAmount: 50,
          date: new Date().toISOString(),
          airline: 'DL',
          isRebook: true,
        }).success
      ).toBe(true);

      expect(
        emailQueueItemEditSchema.safeParse({
          price: 420,
          nonFareExtrasAmount: 70,
          isPoints: 0,
        }).success
      ).toBe(true);

      expect(
        emailQueueItemEditSchema.safeParse({
          price: 420,
          nonFareExtrasAmount: 420,
          isPoints: 0,
        }).success
      ).toBe(false);

      expect(
        emailQueueItemEditSchema.safeParse({
          pnr: 'AS9999',
          operatingPnr: 'AA1234',
          legs: [
            { airline: 'AA', flightNumber: '452', origin: 'DCA', destination: 'JFK', pnr: 'AA1234' },
            { airline: 'BA', flightNumber: '178', origin: 'JFK', destination: 'LHR', pnr: 'BA5678' },
          ],
        }).success
      ).toBe(true);

      expect(
        emailQueueItemEditSchema.safeParse({
          legs: [
            { airline: 'AA', flightNumber: '452', origin: 'DCA', destination: 'JFK' },
            { airline: 'BA', flightNumber: '178', origin: 'ORD', destination: 'LHR' },
          ],
        }).success
      ).toBe(false);
    });

    it('validates round-trip flights, returnDate ordering, and return flight requirements', () => {
      expect(
        flightSchema.safeParse({
          searchMode: 'Route',
          tripType: 'round_trip',
          origin: 'JFK',
          destination: 'LHR',
          departureDate: '2026-12-20',
          returnDate: '2026-12-28',
        }).success
      ).toBe(true);

      expect(
        flightSchema.safeParse({
          searchMode: 'FlightNumber',
          tripType: 'round_trip',
          origin: 'JFK',
          destination: 'LHR',
          departureDate: '2026-12-20',
          returnDate: '2026-12-28',
          airline: 'BA',
          flightNumber: '178',
          returnAirline: 'BA',
          returnFlightNumber: '177',
        }).success
      ).toBe(true);

      // Missing returnDate on round_trip
      expect(
        flightSchema.safeParse({
          searchMode: 'Route',
          tripType: 'round_trip',
          origin: 'JFK',
          destination: 'LHR',
          departureDate: '2026-12-20',
        }).success
      ).toBe(false);

      // returnDate earlier than departureDate
      expect(
        flightSchema.safeParse({
          searchMode: 'Route',
          tripType: 'round_trip',
          origin: 'JFK',
          destination: 'LHR',
          departureDate: '2026-12-20',
          returnDate: '2026-12-19',
        }).success
      ).toBe(false);

      // Missing return flight identity in FlightNumber round_trip mode
      expect(
        flightSchema.safeParse({
          searchMode: 'FlightNumber',
          tripType: 'round_trip',
          origin: 'JFK',
          destination: 'LHR',
          departureDate: '2026-12-20',
          returnDate: '2026-12-28',
          airline: 'BA',
          flightNumber: '178',
        }).success
      ).toBe(false);
    });

    it('validates departureFlexDays (0–3) strictly for one-way Route watches', () => {
      expect(
        flightSchema.safeParse({
          searchMode: 'Route',
          tripType: 'one_way',
          origin: 'DCA',
          destination: 'LAX',
          departureDate: '2026-12-20',
          departureFlexDays: 3,
        }).success
      ).toBe(true);

      // Out of range (> 3)
      expect(
        flightSchema.safeParse({
          searchMode: 'Route',
          tripType: 'one_way',
          origin: 'DCA',
          destination: 'LAX',
          departureDate: '2026-12-20',
          departureFlexDays: 4,
        }).success
      ).toBe(false);

      // Rejected on round_trip
      expect(
        flightSchema.safeParse({
          searchMode: 'Route',
          tripType: 'round_trip',
          origin: 'DCA',
          destination: 'LAX',
          departureDate: '2026-12-20',
          returnDate: '2026-12-27',
          departureFlexDays: 2,
        }).success
      ).toBe(false);

      // Rejected on FlightNumber mode
      expect(
        flightSchema.safeParse({
          searchMode: 'FlightNumber',
          tripType: 'one_way',
          origin: 'DCA',
          destination: 'LAX',
          departureDate: '2026-12-20',
          airline: 'DL',
          flightNumber: '452',
          departureFlexDays: 1,
        }).success
      ).toBe(false);
    });
  });

  describe('settingsPatchSchema', () => {
    it('rejects SSRF hosts and invalid webhook/scraper credentials', () => {
      expect(
        settingsPatchSchema.safeParse({ openfareScraperUrl: 'http://127.0.0.1:4001' }).success
      ).toBe(false);
      expect(
        settingsPatchSchema.safeParse({ smtpHost: '169.254.169.254' }).success
      ).toBe(false);
      expect(
        settingsPatchSchema.safeParse({ discordWebhookUrl: 'https://evil.com/api/webhooks/1/2' })
          .success
      ).toBe(false);
      expect(
        settingsPatchSchema.safeParse({ openfareScraperApiKey: 'invalid_key' }).success
      ).toBe(false);
    });

    it('accepts valid self-hosted scraper and webhook settings', () => {
      const result = settingsPatchSchema.safeParse({
        openfareScraperUrl: 'http://openfarescraper:4001/',
        openfareScraperApiKey: `ofs_${'a'.repeat(64)}`,
        discordWebhookUrl: 'https://discord.com/api/webhooks/123/abc',
        smtpHost: 'smtp.gmail.com',
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.openfareScraperUrl).toBe('http://openfarescraper:4001');
      }
    });

    it('validates autoOpenHistoryOnAddAutomated and autoOpenHistoryOnAddManual boolean bounds', () => {
      expect(
        settingsPatchSchema.safeParse({
          autoOpenHistoryOnAddAutomated: 1,
          autoOpenHistoryOnAddManual: 0,
        }).success
      ).toBe(true);
      expect(
        settingsPatchSchema.safeParse({ autoOpenHistoryOnAddAutomated: 2 }).success
      ).toBe(false);
      expect(
        settingsPatchSchema.safeParse({ autoOpenHistoryOnAddManual: -1 }).success
      ).toBe(false);
    });

    it('validates defaultPassengers, defaultCarryOnBags, defaultCheckedBags, and defaultEstimateStandardWithBag', () => {
      expect(
        settingsPatchSchema.safeParse({
          defaultPassengers: 2,
          defaultCarryOnBags: 1,
          defaultCheckedBags: 1,
          defaultEstimateStandardWithBag: 1,
        }).success
      ).toBe(true);

      expect(settingsPatchSchema.safeParse({ defaultPassengers: 0 }).success).toBe(false);
      expect(settingsPatchSchema.safeParse({ defaultCarryOnBags: 2 }).success).toBe(false);
      expect(settingsPatchSchema.safeParse({ defaultCheckedBags: 3 }).success).toBe(false);
      expect(settingsPatchSchema.safeParse({ meteredFlexMultiCreditEnabled: 1 }).success).toBe(true);
      expect(settingsPatchSchema.safeParse({ meteredFlexMultiCreditEnabled: 2 }).success).toBe(false);
    });
  });
});