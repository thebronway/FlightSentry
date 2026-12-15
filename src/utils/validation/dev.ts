import { z } from 'zod';
import { isValidAirlineCode } from '../airline';
import { isAllianceKey } from '../airlineThemes';
import { IATA_CODE_OR_LIST_REGEX, INVALID_AIRLINE_MESSAGE, scraperApiKeySchema, scraperUrlSchema } from './common';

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