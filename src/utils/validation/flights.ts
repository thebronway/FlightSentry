import { z } from 'zod';
import { isMetroCode } from '../coLocations';
import { isValidAirlineCode } from '../airline';
import { isPointsCurrency } from '../format';
import { getReturnAirportIssue } from '../returnAirports';
import { airlineCodeSchema, commaSeparatedAirlinesOrAlliancesSchema, flightLegsInputSchema, HHMM_TIME_REGEX, IATA_CODE_OR_LIST_REGEX, ignoredItinerariesInputSchema, ignoredItineraryRuleSchema, INVALID_AIRLINE_MESSAGE } from './common';

export const flightBaseObjectSchema = z.object({
  searchMode: z.enum(['Route', 'FlightNumber']),
  tripType: z.enum(['one_way', 'round_trip']).optional().default('one_way'),
  origin: z
    .string()
    .regex(IATA_CODE_OR_LIST_REGEX, 'Must be a 3-letter IATA code or comma-separated IATA codes (e.g. DCA, WAS, or DFW, DAL)')
    .toUpperCase()
    .optional()
    .nullable(),
  destination: z
    .string()
    .regex(IATA_CODE_OR_LIST_REGEX, 'Must be a 3-letter IATA code or comma-separated IATA codes (e.g. DCA, WAS, or DFW, DAL)')
    .toUpperCase()
    .optional()
    .nullable(),
  departureDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Must be YYYY-MM-DD'),
  departureFlexDays: z
    .number()
    .int('Date flexibility must be a whole number of days (0–3)')
    .min(0, 'Date flexibility must be between 0 and 3 days')
    .max(3, 'Date flexibility must be between 0 and 3 days')
    .optional()
    .default(0),
  departureFlexDirection: z
    .enum(['both', 'before', 'after'])
    .optional()
    .default('both'),
  departureTime: z.string().regex(HHMM_TIME_REGEX, 'Must be HH:MM format').optional().nullable().or(z.literal('')),
  arrivalTime: z.string().regex(HHMM_TIME_REGEX, 'Must be HH:MM format').optional().nullable().or(z.literal('')),
  arrivalDayOffset: z.number().int().min(0).max(5).optional().nullable(),
  returnDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Return date must be YYYY-MM-DD').optional().nullable().or(z.literal('')),
  returnDepartureTime: z.string().regex(HHMM_TIME_REGEX, 'Must be HH:MM format').optional().nullable().or(z.literal('')),
  returnArrivalTime: z.string().regex(HHMM_TIME_REGEX, 'Must be HH:MM format').optional().nullable().or(z.literal('')),
  returnArrivalDayOffset: z.number().int().min(0).max(5).optional().nullable(),
  airline: z.string().trim().toUpperCase().optional().nullable(),
  bookingAirline: z
    .string()
    .trim()
    .toUpperCase()
    .refine((val) => !val || isValidAirlineCode(val), INVALID_AIRLINE_MESSAGE)
    .optional()
    .nullable(),
  flightNumber: z.string().regex(/^\d+$/, 'Flight number must be numbers only').optional().nullable(),
  legs: flightLegsInputSchema,
  returnAirline: z
    .string()
    .trim()
    .toUpperCase()
    .refine((val) => !val || isValidAirlineCode(val), INVALID_AIRLINE_MESSAGE)
    .optional()
    .nullable()
    .or(z.literal('')),
  returnFlightNumber: z.string().regex(/^\d+$/, 'Return flight number must be numbers only').optional().nullable().or(z.literal('')),
  returnLegs: flightLegsInputSchema,
  returnOrigin: z
    .string()
    .regex(IATA_CODE_OR_LIST_REGEX, 'Must be a 3-letter IATA code or comma-separated IATA codes (e.g. FLR)')
    .toUpperCase()
    .optional()
    .nullable()
    .or(z.literal('')),
  returnDestination: z
    .string()
    .regex(IATA_CODE_OR_LIST_REGEX, 'Must be a 3-letter IATA code or comma-separated IATA codes (e.g. LCY)')
    .toUpperCase()
    .optional()
    .nullable()
    .or(z.literal('')),
  ignoredItineraries: ignoredItinerariesInputSchema,
  includedAirlines: commaSeparatedAirlinesOrAlliancesSchema,
  excludedAirlines: commaSeparatedAirlinesOrAlliancesSchema,
  pnr: z.string().max(10).optional().nullable(),
  operatingPnr: z.string().trim().toUpperCase().max(10).optional().nullable().or(z.literal('')),
  fareTier: z.enum(['Basic Economy', 'Standard']).default('Standard'),
  cabinClass: z.enum(['economy', 'premium_economy', 'business', 'first']).default('economy'),
  passengers: z.number().int().min(1, 'Passengers must be between 1 and 9').max(9, 'Passengers must be between 1 and 9').optional(),
  carryOnBags: z.number().int().min(0, 'Carry-on bags must be 0 or 1').max(1, 'Carry-on bags must be 0 or 1').optional(),
  checkedBags: z.number().int().min(0, 'Checked bags must be between 0 and 2').max(2, 'Checked bags must be between 0 and 2').optional(),
  estimateStandardWithBag: z.number().int().min(0).max(1).optional(),
  baselinePrice: z.number().positive().optional().nullable(),
  purchasePrice: z.number().positive().optional().nullable(),
  totalPaid: z.number().positive('Total amount paid must be greater than zero').optional().nullable(),
  purchaseInputScale: z.enum(['per_person', 'group_total']).optional(),
  originalPurchasePrice: z.number().positive().optional().nullable(),
  nonFareExtrasAmount: z.number().nonnegative('Non-fare extras cannot be negative').optional().nullable(),
  targetPrice: z.number().positive().optional().nullable(),
  minDropDollar: z.number().nonnegative().optional().nullable(),
  minDropPercent: z.number().nonnegative().optional().nullable(),
  notes: z.string().max(2000, 'Notes must be 2000 characters or fewer').optional().nullable(),
  scheduleOverride: z.string().optional().nullable(),
  disableNotifications: z.number().int().min(0).max(1).optional().default(0),
  earliestDeparture: z.string().regex(HHMM_TIME_REGEX, 'Must be HH:MM format').optional().nullable().or(z.literal('')),
  latestDeparture: z.string().regex(HHMM_TIME_REGEX, 'Must be HH:MM format').optional().nullable().or(z.literal('')),
  noRedeye: z.number().int().min(0).max(1).optional().default(0),
  priceTrackingDirection: z.enum(['drop', 'increase', 'both']).default('drop'),
  minIncreaseDollar: z.number().nonnegative().optional().nullable(),
  minIncreasePercent: z.number().nonnegative().optional().nullable(),
  maxStops: z.number().int().min(0).max(2).optional().nullable(),
  currency: z.string().max(50).optional().nullable(),
  taxesAmount: z.number().nonnegative().optional().nullable(),
  taxesCurrency: z.string().trim().toUpperCase().max(10).optional().nullable().or(z.literal('')),
  monitorRouteAlternatives: z.number().int().min(0).max(1).optional().default(0),
  bookingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Must be YYYY-MM-DD').optional().nullable(),
  isManual: z.number().int().min(0).max(1).optional().default(0),
  isPaused: z.number().int().min(0).max(1).optional().default(0),
  maxLayoverMinutes: z.number().int().nonnegative().optional().nullable(),
  excludedConnectingAirports: z.string().optional().nullable(),
  maxTotalDurationMinutes: z.number().int().positive().optional().nullable(),
});

export const flightSchema = flightBaseObjectSchema.superRefine((data, ctx) => {
  const isRoundTrip = data.tripType === 'round_trip';
  const hasLegs = Array.isArray(data.legs) && data.legs.length >= 2;
  const hasReturnLegs = Array.isArray(data.returnLegs) && data.returnLegs.length >= 2;

  if (hasLegs && data.searchMode !== 'FlightNumber') {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['legs'],
      message: 'Multi-leg layover tracking requires searchMode to be FlightNumber',
    });
  }

  if (hasReturnLegs && (!isRoundTrip || data.searchMode !== 'FlightNumber')) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['returnLegs'],
      message: 'Multi-leg return tracking requires round_trip and searchMode FlightNumber',
    });
  }

  const flexDays = data.departureFlexDays ?? 0;
  if (flexDays > 0 && (isRoundTrip || data.searchMode !== 'Route')) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['departureFlexDays'],
      message: 'Flexible departure date windows (±1 to ±3 days) are only supported for one-way Route watches',
    });
  }

  if (isRoundTrip) {
    const cleanReturnDate = (data.returnDate || '').trim();
    if (!cleanReturnDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['returnDate'],
        message: 'Return date is required for round-trip flights',
      });
    } else if (cleanReturnDate < data.departureDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['returnDate'],
        message: 'Return date must be on or after the outbound departure date',
      });
    }

    if (data.searchMode === 'FlightNumber' && !hasReturnLegs) {
      const cleanReturnAirline = (data.returnAirline || '').trim().toUpperCase();
      if (!isValidAirlineCode(cleanReturnAirline)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['returnAirline'],
          message: INVALID_AIRLINE_MESSAGE,
        });
      }
      if (!data.returnFlightNumber || !data.returnFlightNumber.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['returnFlightNumber'],
          message: 'Return flight number is required when tracking a specific round-trip flight',
        });
      }
    }
  }

  const cleanAirline = (data.airline || '').trim().toUpperCase();
  if (data.searchMode === 'FlightNumber') {
    if (!hasLegs && !isValidAirlineCode(cleanAirline)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['airline'],
        message: INVALID_AIRLINE_MESSAGE,
      });
    }
    if (!hasLegs && (!data.flightNumber || !data.flightNumber.trim())) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['flightNumber'],
        message: 'Flight number is required when tracking a specific flight',
      });
    }
  } else if (cleanAirline && cleanAirline !== 'POINTS' && cleanAirline !== 'MANUAL' && !isValidAirlineCode(cleanAirline)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['airline'],
      message: INVALID_AIRLINE_MESSAGE,
    });
  }

  if (data.searchMode === 'FlightNumber' && data.monitorRouteAlternatives !== 1) {
    if (data.origin && (!/^[A-Z]{3}$/.test(data.origin) || isMetroCode(data.origin))) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['origin'],
        message: 'Origin must be a single 3-letter IATA airport code unless monitoring route alternatives',
      });
    }
    if (data.destination && (!/^[A-Z]{3}$/.test(data.destination) || isMetroCode(data.destination))) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['destination'],
        message: 'Destination must be a single 3-letter IATA airport code unless monitoring route alternatives',
      });
    }
  }

  // Return legs decide the return airports when they are given
  if (!hasReturnLegs) {
    const issue = getReturnAirportIssue(data, {
      singleAirportOnly: data.searchMode === 'FlightNumber' && data.monitorRouteAlternatives !== 1,
    });
    if (issue) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: [issue.field], message: issue.message });
    }
  }

  const hasPaidAmount = Boolean(
    (data.purchasePrice && data.purchasePrice > 0) || (data.totalPaid && data.totalPaid > 0)
  );
  const isBooked = Boolean(hasPaidAmount || data.pnr);

  if (
    !isPointsCurrency(data.currency) &&
    typeof data.totalPaid === 'number' &&
    data.totalPaid > 0 &&
    typeof data.nonFareExtrasAmount === 'number' &&
    data.nonFareExtrasAmount >= data.totalPaid
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['nonFareExtrasAmount'],
      message: 'Non-fare extras must be less than total amount paid so tracked base airfare remains greater than zero',
    });
  }

  const isPointsOrManual = data.isManual === 1 || isPointsCurrency(data.currency);
  if (isPointsOrManual && !isBooked && (!data.baselinePrice || data.baselinePrice <= 0)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['baselinePrice'],
      message: isPointsCurrency(data.currency)
        ? 'Starting points rate must be greater than 0 when watching a points/miles flight'
        : 'Initial baseline fare must be greater than 0 when watching a manual flight',
    });
  }
});

export const flightStatusSchema = z
  .object({
    status: z.enum(['Watching', 'Booked', 'Past']).optional(),
    isPaused: z.number().int().min(0).max(1).optional(),
  })
  .refine((data) => data.status !== undefined || data.isPaused !== undefined, {
    message: 'Either status or isPaused must be provided',
  });

export const flightIgnoreActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('add'),
    rule: ignoredItineraryRuleSchema,
  }),
  z.object({
    action: z.literal('remove'),
    rule: ignoredItineraryRuleSchema,
  }),
  z.object({
    action: z.literal('clear'),
  }),
]);

export const cleanupPastFlightsSchema = z.discriminatedUnion('scope', [
  z.object({
    scope: z.literal('all'),
  }),
  z.object({
    scope: z.literal('retention'),
    retentionDays: z.number().int().min(1).max(3650),
  }),
]);

export const manualPriceEntrySchema = z
  .object({
    price: z.number().positive('Price or points must be greater than zero').optional(),
    totalPaid: z.number().positive('Total amount paid must be greater than zero').optional().nullable(),
    nonFareExtrasAmount: z.number().nonnegative('Non-fare extras cannot be negative').optional().nullable(),
    purchaseInputScale: z.enum(['per_person', 'group_total']).optional(),
    date: z
      .string()
      .min(1, 'Date is required')
      .refine(
        (val) => {
          const time = new Date(val).getTime();
          return !isNaN(time) && time <= Date.now() + 60000;
        },
        'Date and time cannot be in the future'
      ),
    airline: airlineCodeSchema,
    flightNumber: z.string().regex(/^\d+$/, 'Flight number must be numeric').optional().nullable().or(z.literal('')),
    origin: z.string().regex(IATA_CODE_OR_LIST_REGEX, 'Origin must be a 3-letter IATA code or comma-separated IATA codes').optional().nullable().or(z.literal('')),
    destination: z.string().regex(IATA_CODE_OR_LIST_REGEX, 'Destination must be a 3-letter IATA code or comma-separated IATA codes').optional().nullable().or(z.literal('')),
    isRebook: z.boolean().optional().default(false),
    pnr: z.string().max(10).optional().nullable().or(z.literal('')),
    notes: z.string().max(2000, 'Notes must be 2000 characters or fewer').optional().nullable(),
  })
  .superRefine((data, ctx) => {
    const hasPrice = typeof data.price === 'number' && data.price > 0;
    const hasTotalPaid = typeof data.totalPaid === 'number' && data.totalPaid > 0;
    if (!hasPrice && !hasTotalPaid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['price'],
        message: 'Price or total amount paid must be greater than zero',
      });
    }
    if (
      hasTotalPaid &&
      typeof data.nonFareExtrasAmount === 'number' &&
      data.nonFareExtrasAmount >= data.totalPaid!
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['nonFareExtrasAmount'],
        message: 'Non-fare extras must be less than total amount paid',
      });
    }
  });

/** Optional flight to switch to when accepting a schedule change alert. */
export const scheduleAlertAcceptSchema = z
  .object({
    airline: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{2}$/, 'airline must be a 2-character IATA code.'),
    flightNumber: z.string().trim().regex(/^\d{1,5}$/, 'flightNumber must be 1 to 5 digits.'),
  })
  .strict()
  .nullable()
  .optional();

/** Optional body for dismissing a schedule change. `stopTracking` also pauses the flight. */
export const scheduleChangeDismissSchema = z
  .object({ stopTracking: z.boolean().optional() })
  .strict()
  .nullable()
  .optional();
