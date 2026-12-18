import { z } from 'zod';
import { isValidAirlineCode } from '../airline';
import { isAllianceKey } from '../airlineThemes';
import { commaSeparatedAirlinesOrAlliancesSchema, flightLegsInputSchema, IATA_CODE_OR_LIST_REGEX, INVALID_AIRLINE_MESSAGE, scraperApiKeySchema, scraperUrlSchema } from './common';

export const devProviderIdSchema = z.enum([
  'serpapi',
  'searchapi',
  'openfarescraper',
]);

export const devProviderTestSchema = z.object({
  origin: z
    .string()
    .trim()
    .toUpperCase()
    .regex(
      IATA_CODE_OR_LIST_REGEX,
      'Origin must be a 3-letter IATA code or comma-separated IATA codes (e.g. JFK or NYC)'
    ),
  destination: z
    .string()
    .trim()
    .toUpperCase()
    .regex(
      IATA_CODE_OR_LIST_REGEX,
      'Destination must be a 3-letter IATA code or comma-separated IATA codes (e.g. LAX or WAS)'
    ),
  tripType: z.enum(['one_way', 'round_trip']).default('one_way'),
  departureDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Departure date must be YYYY-MM-DD'),
  departureFlexDays: z.number().int().min(0).max(3).default(0),
  departureFlexDirection: z.enum(['both', 'before', 'after']).default('both'),
  returnDate: z
    .string()
    .trim()
    .regex(/^(\d{4}-\d{2}-\d{2})?$/, 'Return date must be YYYY-MM-DD')
    .optional()
    .nullable()
    .or(z.literal('')),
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
    .regex(/^(?:[A-Z0-9]{2}\s*)?\d{1,5}$/i, 'Return flight number must be numeric (e.g. 453) or carrier + digits (e.g. DL453)')
    .optional()
    .nullable()
    .or(z.literal('')),
  cabinClass: z
    .enum(['economy', 'premium_economy', 'business', 'first'])
    .default('economy'),
  fareTier: z
    .enum(['Basic Economy', 'Standard'])
    .default('Standard'),
  passengers: z.number().int().min(1).max(9).default(1),
  carryOnBags: z.number().int().min(0).max(1).default(0),
  checkedBags: z.number().int().min(0).max(2).default(0),
  airline: z
    .string()
    .trim()
    .max(32)
    .refine((val) => {
      if (!val || val.toUpperCase() === 'ALL') return true;
      const tokens = val
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean);
      return tokens.every((token) => isAllianceKey(token) || isValidAirlineCode(token));
    }, INVALID_AIRLINE_MESSAGE)
    .optional()
    .nullable()
    .or(z.literal('')),
  flightNumber: z
    .string()
    .trim()
    .regex(/^(?:[A-Z0-9]{2}\s*)?\d{1,5}$/i, 'Flight number must be numeric (e.g. 452) or carrier + digits (e.g. DL452)')
    .optional()
    .nullable()
    .or(z.literal('')),
  providers: z
    .array(devProviderIdSchema)
    .min(1, 'Select at least one provider to test')
    .max(3)
    .transform((list) => Array.from(new Set(list))),
  overrides: z
    .object({
      serpapi: z
        .object({
          apiKey: z.string().trim().max(512).optional().nullable().or(z.literal('')),
        })
        .optional(),
      searchapi: z
        .object({
          apiKey: z.string().trim().max(512).optional().nullable().or(z.literal('')),
        })
        .optional(),
      openfarescraper: z
        .object({
          apiKey: scraperApiKeySchema,
          scraperUrl: scraperUrlSchema,
        })
        .optional(),
    })
    .optional()
    .default({}),
});

export type DevProviderTestInput = z.infer<typeof devProviderTestSchema>;

const devOfsOverridesSchema = z
  .object({
    apiKey: scraperApiKeySchema,
    scraperUrl: scraperUrlSchema,
  })
  .optional()
  .default({});

const devOfsExpectationSchema = z
  .object({
    expectedEngine: z.enum(['google', 'kayak', 'any']).optional(),
    expectRoundTripSlice: z.boolean().optional(),
    expectMultiDateCount: z.number().int().min(1).max(7).optional(),
    expectPassengerScaling: z.number().int().min(1).max(9).optional(),
    expectStandardBagProxy: z.boolean().optional(),
    expectZeroBasicDegradation: z.boolean().optional(),
    expectMaxStops: z.number().int().min(0).max(3).optional(),
    expectAllowedCarriers: z.array(z.string().trim().toUpperCase()).max(30).optional(),
    expectExcludedCarriers: z.array(z.string().trim().toUpperCase()).max(30).optional(),
    expectCurrency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).optional(),
    expectProvenanceOrCodeshares: z.boolean().optional(),
    allowSoldOutAsWarn: z.boolean().optional(),
  })
  .optional();

export const devOfsTestCaseSchema = z
  .object({
    id: z.string().trim().min(1).max(80).regex(/^[a-zA-Z0-9_-]+$/, 'Invalid case ID'),
    title: z.string().trim().min(1).max(140),
    category: z.string().trim().min(1).max(80).default('Custom'),
    description: z.string().trim().max(400).default(''),
    tier: z.enum(['smoke', 'standard', 'extended', 'full']).default('smoke'),
    searchMode: z.enum(['Route', 'FlightNumber']).default('Route'),
    tripType: z.enum(['one_way', 'round_trip']).default('one_way'),
    origin: z
      .string()
      .trim()
      .toUpperCase()
      .regex(IATA_CODE_OR_LIST_REGEX, 'Origin must be a 3-letter IATA code or comma-separated IATA codes'),
    destination: z
      .string()
      .trim()
      .toUpperCase()
      .regex(IATA_CODE_OR_LIST_REGEX, 'Destination must be a 3-letter IATA code or comma-separated IATA codes'),
    departureDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Departure date must be YYYY-MM-DD'),
    departureFlexDays: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]).optional().default(0),
    departureFlexDirection: z.enum(['both', 'before', 'after']).optional().default('both'),
    returnDate: z
      .string()
      .trim()
      .regex(/^(\d{4}-\d{2}-\d{2})?$/, 'Return date must be YYYY-MM-DD')
      .optional()
      .nullable()
      .or(z.literal('')),
    cabinClass: z.enum(['economy', 'premium_economy', 'business', 'first']).default('economy'),
    fareTier: z.enum(['Basic Economy', 'Standard']).default('Standard'),
    passengers: z.number().int().min(1).max(9).default(1),
    carryOnBags: z.number().int().min(0).max(1).default(0),
    checkedBags: z.number().int().min(0).max(2).default(0),
    estimateStandardWithBag: z.boolean().optional().default(true),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^([A-Z]{3})?$/, 'Currency must be a 3-letter ISO code')
      .optional()
      .nullable()
      .or(z.literal('')),
    maxStops: z.number().int().min(0).max(2).optional().nullable(),
    airline: z
      .string()
      .trim()
      .toUpperCase()
      .refine((val) => !val || val === 'ALL' || isValidAirlineCode(val), INVALID_AIRLINE_MESSAGE)
      .optional()
      .nullable()
      .or(z.literal('')),
    flightNumber: z
      .string()
      .trim()
      .regex(/^(\d{1,5})?$/, 'Flight number must be 1–5 digits')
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
      .regex(/^(\d{1,5})?$/, 'Return flight number must be 1–5 digits')
      .optional()
      .nullable()
      .or(z.literal('')),
    returnLegs: flightLegsInputSchema,
    includedAirlines: commaSeparatedAirlinesOrAlliancesSchema,
    excludedAirlines: commaSeparatedAirlinesOrAlliancesSchema,
    monitorRouteAlternatives: z.boolean().optional().default(false),
    providerOverride: z.enum(['google', 'kayak']).optional().nullable(),
    includeRawDom: z.boolean().optional().default(false),
    expectations: devOfsExpectationSchema,
  })
  .superRefine((data, ctx) => {
    if (data.tripType === 'round_trip') {
      const cleanRet = (data.returnDate || '').trim();
      if (!cleanRet) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['returnDate'],
          message: 'Return date is required for round-trip test cases',
        });
      } else if (cleanRet < data.departureDate) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['returnDate'],
          message: 'Return date must be on or after departure date',
        });
      }
    }
  });

export const devOfsTestRequestSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('health'),
    overrides: devOfsOverridesSchema,
  }),
  z.object({
    action: z.literal('scrape'),
    testCase: devOfsTestCaseSchema,
    countUsage: z.boolean().optional().default(false),
    overrides: devOfsOverridesSchema,
  }),
]);

export type DevOfsTestRequestInput = z.infer<typeof devOfsTestRequestSchema>;