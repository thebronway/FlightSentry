import { z } from 'zod';
import { isValidAirlineCode } from '../airline';
import { airlineCodeSchema, commaSeparatedAirlinesOrAlliancesSchema, flightLegsInputSchema, HHMM_TIME_REGEX, IATA_CODE_OR_LIST_REGEX, INVALID_AIRLINE_MESSAGE } from './common';
import { flightBaseObjectSchema, flightSchema } from './flights';

export const createApiKeySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'API key name is required')
    .max(80, 'API key name must be 80 characters or fewer'),
  scope: z.enum(['read', 'write', 'admin']).default('read'),
  expiresInDays: z
    .number()
    .int('Expiration must be a whole number of days')
    .min(1, 'Expiration must be at least 1 day')
    .max(3650, 'Expiration cannot exceed 3650 days')
    .optional()
    .nullable(),
});

export const publicFlightCreateSchema = flightSchema.and(
  z.object({
    status: z.enum(['Watching', 'Booked']).optional(),
    isPaused: z.number().int().min(0).max(1).optional(),
    runInitialCheck: z.boolean().optional().default(true),
  })
);

export const publicFlightPatchSchema = flightBaseObjectSchema
  .extend({
    status: z.enum(['Watching', 'Booked', 'Past']),
  })
  .partial()
  .strict();

export const publicFlightHistoryEntrySchema = z.object({
  price: z.number().positive('Price or points must be greater than zero'),
  date: z
    .string()
    .refine((val) => {
      const time = new Date(val).getTime();
      return !Number.isNaN(time) && time <= Date.now() + 60000;
    }, 'Date and time cannot be in the future')
    .optional(),
  airline: airlineCodeSchema,
  flightNumber: z
    .string()
    .regex(/^\d+$/, 'Flight number must be numeric')
    .optional()
    .nullable()
    .or(z.literal('')),
  origin: z
    .string()
    .trim()
    .toUpperCase()
    .regex(IATA_CODE_OR_LIST_REGEX, 'Origin must be a 3-letter IATA code or comma-separated IATA codes')
    .optional()
    .nullable()
    .or(z.literal('')),
  destination: z
    .string()
    .trim()
    .toUpperCase()
    .regex(IATA_CODE_OR_LIST_REGEX, 'Destination must be a 3-letter IATA code or comma-separated IATA codes')
    .optional()
    .nullable()
    .or(z.literal('')),
});

export const publicFlightConvertSchema = z
  .object({
    targetMode: z.enum(['booked', 'flight_watch', 'route_watch']).optional().default('booked'),
    purchasePrice: z.number().positive('Purchase price must be greater than zero').optional().nullable(),
    totalPaid: z.number().positive('Total amount paid must be greater than zero').optional().nullable(),
    nonFareExtrasAmount: z.number().nonnegative('Non-fare extras cannot be negative').optional().nullable(),
    purchaseInputScale: z.enum(['per_person', 'group_total']).optional(),
    observedPrice: z.number().positive('Observed price must be greater than zero').optional().nullable(),
    keepOriginalBaseline: z.boolean().optional().default(false),
    airline: z.string().trim().toUpperCase().optional().nullable(),
    flightNumber: z
      .string()
      .trim()
      .regex(/^\d+$/, 'Flight number must be numbers only')
      .optional()
      .nullable()
      .or(z.literal('')),
    legs: flightLegsInputSchema,
    returnAirline: z
      .string()
      .trim()
      .toUpperCase()
      .refine((val) => !val || isValidAirlineCode(val), INVALID_AIRLINE_MESSAGE)
      .optional()
      .nullable()
      .or(z.literal('')),
    returnFlightNumber: z
      .string()
      .trim()
      .regex(/^\d+$/, 'Return flight number must be numbers only')
      .optional()
      .nullable()
      .or(z.literal('')),
    returnLegs: flightLegsInputSchema,
    returnOrigin: z
      .string()
      .trim()
      .toUpperCase()
      .regex(IATA_CODE_OR_LIST_REGEX, 'Return From must be a 3-letter IATA code or comma-separated IATA codes')
      .optional()
      .nullable()
      .or(z.literal('')),
    returnDestination: z
      .string()
      .trim()
      .toUpperCase()
      .regex(IATA_CODE_OR_LIST_REGEX, 'Return To must be a 3-letter IATA code or comma-separated IATA codes')
      .optional()
      .nullable()
      .or(z.literal('')),
    departureDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Must be YYYY-MM-DD')
      .optional()
      .nullable(),
    bookingDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Must be YYYY-MM-DD')
      .optional()
      .nullable()
      .or(z.literal('')),
    pnr: z.string().trim().max(10).optional().nullable().or(z.literal('')),
    currency: z.string().trim().max(50).optional().nullable().or(z.literal('')),
    taxesAmount: z.number().nonnegative().optional().nullable(),
    taxesCurrency: z.string().trim().toUpperCase().max(10).optional().nullable().or(z.literal('')),
    monitorRouteAlternatives: z.number().int().min(0).max(1).optional().default(1),
    origin: z
      .string()
      .trim()
      .toUpperCase()
      .regex(IATA_CODE_OR_LIST_REGEX, 'Origin must be a 3-letter IATA code or comma-separated IATA codes')
      .optional()
      .nullable(),
    destination: z
      .string()
      .trim()
      .toUpperCase()
      .regex(IATA_CODE_OR_LIST_REGEX, 'Destination must be a 3-letter IATA code or comma-separated IATA codes')
      .optional()
      .nullable(),
    includedAirlines: commaSeparatedAirlinesOrAlliancesSchema,
    excludedAirlines: commaSeparatedAirlinesOrAlliancesSchema,
    maxStops: z.number().int().min(0).max(2).optional().nullable(),
    earliestDeparture: z
      .string()
      .regex(HHMM_TIME_REGEX, 'Must be HH:MM format')
      .optional()
      .nullable()
      .or(z.literal('')),
    latestDeparture: z
      .string()
      .regex(HHMM_TIME_REGEX, 'Must be HH:MM format')
      .optional()
      .nullable()
      .or(z.literal('')),
    noRedeye: z.number().int().min(0).max(1).optional().default(0),
    maxLayoverMinutes: z.number().int().nonnegative().optional().nullable(),
    excludedConnectingAirports: z.string().optional().nullable(),
    maxTotalDurationMinutes: z.number().int().positive().optional().nullable(),
  })
  .superRefine((data, ctx) => {
    const mode = data.targetMode || 'booked';

    const hasPurchasePrice = Boolean(data.purchasePrice && data.purchasePrice > 0);
    const hasTotalPaid = Boolean(data.totalPaid && data.totalPaid > 0);

    if (mode === 'booked' && !hasPurchasePrice && !hasTotalPaid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['purchasePrice'],
        message: 'Purchase price or totalPaid must be greater than zero',
      });
    }

    if (
      mode === 'booked' &&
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

    if (mode === 'booked' || mode === 'flight_watch') {
      const hasLegs = Array.isArray(data.legs) && data.legs.length >= 2;
      if (!hasLegs) {
        const cleanAirline = (data.airline || '').trim().toUpperCase();
        if (!isValidAirlineCode(cleanAirline)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['airline'],
            message: INVALID_AIRLINE_MESSAGE,
          });
        }
        if (!data.flightNumber || !data.flightNumber.trim()) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['flightNumber'],
            message: 'Flight number is required',
          });
        }
      }
    }
  });

export const publicFlightRebookSchema = z
  .object({
    newPrice: z.number().positive('New rebooked price must be greater than zero').optional(),
    totalPaid: z.number().positive('Total amount paid must be greater than zero').optional().nullable(),
    nonFareExtrasAmount: z.number().nonnegative('Non-fare extras cannot be negative').optional().nullable(),
    purchaseInputScale: z.enum(['per_person', 'group_total']).optional(),
    airline: airlineCodeSchema.optional().nullable(),
    flightNumber: z
      .string()
      .trim()
      .regex(/^\d+$/, 'Flight number must be numeric')
      .optional()
      .nullable()
      .or(z.literal('')),
    origin: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, 'Origin must be a 3-letter IATA airport code')
      .optional()
      .nullable()
      .or(z.literal('')),
    destination: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, 'Destination must be a 3-letter IATA airport code')
      .optional()
      .nullable()
      .or(z.literal('')),
    pnr: z.string().trim().max(10).optional().nullable().or(z.literal('')),
    notes: z.string().max(2000, 'Notes must be 2000 characters or fewer').optional().nullable(),
    checkedAt: z
      .string()
      .refine((val) => {
        const time = new Date(val).getTime();
        return !Number.isNaN(time) && time <= Date.now() + 60000;
      }, 'Timestamp cannot be in the future')
      .optional(),
  })
  .superRefine((data, ctx) => {
    const hasNewPrice = typeof data.newPrice === 'number' && data.newPrice > 0;
    const hasTotalPaid = typeof data.totalPaid === 'number' && data.totalPaid > 0;
    if (!hasNewPrice && !hasTotalPaid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['newPrice'],
        message: 'newPrice or totalPaid must be greater than zero',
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

export const publicRouteLookupSchema = z.object({
  airline: airlineCodeSchema,
  flightNumber: z
    .string()
    .trim()
    .min(1, 'Flight number is required')
    .max(10, 'Flight number is too long'),
  departureDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Departure date must be YYYY-MM-DD')
    .optional()
    .nullable()
    .or(z.literal('')),
});