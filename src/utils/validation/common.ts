import { z } from 'zod';
import { isMetroCode } from '../coLocations';
import { isValidAirlineCode } from '../airline';
import { isAllianceKey } from '../airlineThemes';
import { isBlockedSsrfHost, isOfficialDiscordWebhookUrl, isOfficialSlackWebhookUrl, isSafeOutboundHttpUrl, isValidNetworkHost } from '../ssrfValidation';

export const INVALID_AIRLINE_MESSAGE =
  "Carrier must be a valid 2-character IATA code (e.g. DL, B6, 9W) and cannot be 'XX' or 'UN'";

export const IATA_CODE_OR_LIST_REGEX = /^([A-Z]{3})(\s*,\s*[A-Z]{3})*$/;
export const HHMM_TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export const airlineCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .refine((val) => isValidAirlineCode(val), INVALID_AIRLINE_MESSAGE);

export const trackedFlightLegSchema = z
  .object({
    airline: airlineCodeSchema,
    bookingAirline: z
      .string()
      .trim()
      .toUpperCase()
      .refine((val) => !val || isValidAirlineCode(val), INVALID_AIRLINE_MESSAGE)
      .optional()
      .nullable(),
    flightNumber: z
      .string()
      .trim()
      .regex(/^\d+$/, 'Leg flight number must be numbers only')
      .min(1, 'Leg flight number is required'),
    origin: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, 'Leg origin must be a 3-letter IATA airport code')
      .refine((val) => !isMetroCode(val), 'Leg origin must be a specific airport code, not a metro cluster'),
    destination: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, 'Leg destination must be a 3-letter IATA airport code')
      .refine((val) => !isMetroCode(val), 'Leg destination must be a specific airport code, not a metro cluster'),
    pnr: z
      .string()
      .trim()
      .toUpperCase()
      .max(10, 'Leg PNR must be 10 characters or fewer')
      .optional()
      .nullable()
      .or(z.literal(''))
      .transform((val) => (val ? val : null)),
  })
  .refine((leg) => leg.origin !== leg.destination, {
    message: 'Leg origin and destination airports must be different',
    path: ['destination'],
  });

const normalizedLegsArraySchema = z
  .array(trackedFlightLegSchema)
  .min(2, 'Connecting itineraries must include at least 2 flight legs')
  .max(4, 'Connecting itineraries can include at most 4 flight legs')
  .superRefine((legs, ctx) => {
    for (let i = 0; i < legs.length - 1; i++) {
      if (legs[i].destination !== legs[i + 1].origin) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [i + 1, 'origin'],
          message: `Leg ${i + 2} origin (${legs[i + 1].origin}) must match Leg ${i + 1} destination (${legs[i].destination})`,
        });
      }
    }
    if (legs[0].origin === legs[legs.length - 1].destination) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [legs.length - 1, 'destination'],
        message: 'Initial origin and final destination airports must be different',
      });
    }
  });

export const flightLegsInputSchema = z.preprocess((val) => {
  if (val === undefined || val === null || val === '') return null;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return null;
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed) && parsed.length === 0) return null;
      return parsed;
    } catch {
      return val;
    }
  }
  if (Array.isArray(val) && val.length === 0) return null;
  return val;
}, normalizedLegsArraySchema.nullable()).optional();

export const ignoredItineraryRuleSchema = z
  .object({
    airline: airlineCodeSchema,
    flightNumber: z
      .string()
      .trim()
      .regex(/^\d{1,5}$/, 'Ignored flight number must be 1–5 digits'),
    origin: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, 'Ignored flight origin must be a 3-letter IATA airport code')
      .refine((val) => !isMetroCode(val), 'Ignored flight origin must be a physical airport code, not a metro cluster')
      .optional()
      .nullable()
      .or(z.literal(''))
      .transform((val) => (val ? val : null)),
    destination: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, 'Ignored flight destination must be a 3-letter IATA airport code')
      .refine((val) => !isMetroCode(val), 'Ignored flight destination must be a physical airport code, not a metro cluster')
      .optional()
      .nullable()
      .or(z.literal(''))
      .transform((val) => (val ? val : null)),
    label: z
      .string()
      .trim()
      .max(80, 'Label must be 80 characters or fewer')
      .optional()
      .nullable()
      .or(z.literal(''))
      .transform((val) => (val ? val : null)),
  })
  .refine((rule) => !rule.origin || !rule.destination || rule.origin !== rule.destination, {
    message: 'Ignored flight origin and destination must be different',
    path: ['destination'],
  });

export const ignoredItinerariesInputSchema = z
  .preprocess((val) => {
    if (val === undefined) return undefined;
    if (val === null || val === '') return [];
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (!trimmed) return [];
      try {
        return JSON.parse(trimmed);
      } catch {
        return val;
      }
    }
    return val;
  }, z.array(ignoredItineraryRuleSchema).max(100, 'At most 100 ignored flights can be stored per flight').transform((rules) => JSON.stringify(rules)))
  .optional();

export const commaSeparatedAirlinesOrAlliancesSchema = z
  .string()
  .optional()
  .nullable()
  .refine((val) => {
    if (!val || !val.trim()) return true;
    const tokens = val
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    return tokens.every((token) => isAllianceKey(token) || isValidAirlineCode(token));
  }, "All airlines must be valid 2-character IATA codes (excluding 'XX' and 'UN') or recognized alliances");

export const safeHttpUrlSchema = z
  .string()
  .trim()
  .url('Must be a valid URL')
  .refine(
    (val) => isSafeOutboundHttpUrl(val),
    'URL must use http or https without embedded credentials, loopback, or cloud metadata hosts'
  );

export const discordWebhookUrlSchema = z
  .string()
  .trim()
  .url('Must be a valid URL')
  .refine(
    (val) => isOfficialDiscordWebhookUrl(val),
    'Discord webhook URL must use https://discord.com/api/webhooks/...'
  )
  .optional()
  .nullable()
  .or(z.literal(''));

export const slackWebhookUrlSchema = z
  .string()
  .trim()
  .url('Must be a valid URL')
  .refine(
    (val) => isOfficialSlackWebhookUrl(val),
    'Slack webhook URL must use https://hooks.slack.com/services/...'
  )
  .optional()
  .nullable()
  .or(z.literal(''));

export const genericWebhookUrlSchema = safeHttpUrlSchema
  .optional()
  .nullable()
  .or(z.literal(''));

export const smtpHostSchema = z
  .string()
  .trim()
  .max(255)
  .refine(
    (val) => !val || (isValidNetworkHost(val) && !isBlockedSsrfHost(val)),
    'SMTP host must be a valid hostname or non-loopback/non-metadata IP address'
  )
  .optional()
  .nullable()
  .or(z.literal(''));

export const scraperUrlSchema = safeHttpUrlSchema
  .transform((val) => val.replace(/\/+$/, ''))
  .optional()
  .nullable()
  .or(z.literal(''));

export const scraperApiKeySchema = z
  .string()
  .trim()
  .regex(/^ofs_[a-f0-9]{64}$/, 'API key must match ofs_<64 lowercase hex characters>')
  .optional()
  .nullable()
  .or(z.literal(''));