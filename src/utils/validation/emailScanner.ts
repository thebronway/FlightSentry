import { z } from 'zod';
import { isValidAirlineCode } from '../airline';
import { isBlockedSsrfHost, isValidNetworkHost } from '../ssrfValidation';
import { flightLegsInputSchema, IATA_CODE_OR_LIST_REGEX, INVALID_AIRLINE_MESSAGE } from './common';

const imapHostSchema = z
  .string()
  .trim()
  .min(1, 'IMAP host is required')
  .max(255)
  .refine(
    (val) => isValidNetworkHost(val),
    'IMAP host must be a valid hostname or IP address'
  )
  .refine(
    (val) => !isBlockedSsrfHost(val),
    'IMAP host cannot target loopback or cloud metadata addresses'
  );

const imapFolderSchema = z
  .string()
  .trim()
  .min(1)
  .max(128)
  .default('INBOX');

export const imapConnectionTestSchema = z.object({
  accountId: z.number().int().positive().optional().nullable(),
  host: imapHostSchema,
  port: z.number().int().min(1).max(65535).default(993),
  tls: z.number().min(0).max(1).default(1),
  username: z.string().trim().min(1, 'IMAP username is required').max(255),
  password: z.string().max(512).optional().nullable().or(z.literal('')),
  folder: imapFolderSchema,
});

export const imapAccountCreateSchema = z.object({
  label: z.string().trim().min(1, 'Account label is required').max(80),
  host: imapHostSchema,
  port: z.number().int().min(1).max(65535).default(993),
  tls: z.number().min(0).max(1).default(1),
  username: z.string().trim().min(1, 'IMAP username is required').max(255),
  password: z.string().min(1, 'IMAP password is required').max(512),
  folder: imapFolderSchema,
  enabled: z.number().min(0).max(1).default(1),
});

export const imapAccountUpdateSchema = z.object({
  label: z.string().trim().min(1, 'Account label is required').max(80).optional(),
  host: imapHostSchema.optional(),
  port: z.number().int().min(1).max(65535).optional(),
  tls: z.number().min(0).max(1).optional(),
  username: z.string().trim().min(1, 'IMAP username is required').max(255).optional(),
  password: z.string().max(512).optional().nullable().or(z.literal('')),
  folder: z.string().trim().min(1).max(128).optional(),
  enabled: z.number().min(0).max(1).optional(),
});

export const imapAccountToggleSchema = z.object({
  enabled: z
    .union([z.number().int().min(0).max(1), z.boolean()])
    .transform((val) => (val === true || val === 1 ? 1 : 0)),
});

export const inboxEmailEditSchema = z.object({
  eventType: z.enum(['new_booking', 'rebook', 'schedule_change', 'cancellation']).optional(),
  pnr: z.string().trim().toUpperCase().max(10).optional().nullable().or(z.literal('')),
  operatingPnr: z.string().trim().toUpperCase().max(10).optional().nullable().or(z.literal('')),
  airline: z
    .string()
    .trim()
    .toUpperCase()
    .refine((val) => !val || isValidAirlineCode(val), INVALID_AIRLINE_MESSAGE)
    .optional()
    .nullable()
    .or(z.literal('')),
  flightNumber: z
    .string()
    .trim()
    .regex(/^\d*$/, 'Flight number must be digits only')
    .max(6)
    .optional()
    .nullable()
    .or(z.literal('')),
  legs: flightLegsInputSchema,
  origin: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^([A-Z]{3})?$/, 'Origin must be a 3-letter IATA airport code')
    .optional()
    .nullable()
    .or(z.literal('')),
  destination: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^([A-Z]{3})?$/, 'Destination must be a 3-letter IATA airport code')
    .optional()
    .nullable()
    .or(z.literal('')),
  tripType: z.enum(['one_way', 'round_trip']).optional(),
  departureDate: z
    .string()
    .trim()
    .regex(/^(\d{4}-\d{2}-\d{2})?$/, 'Departure date must be YYYY-MM-DD')
    .optional()
    .nullable()
    .or(z.literal('')),
  departureTime: z
    .string()
    .trim()
    .regex(/^(([01]\d|2[0-3]):[0-5]\d)?$/, 'Departure time must be HH:MM')
    .optional()
    .nullable()
    .or(z.literal('')),
  arrivalTime: z
    .string()
    .trim()
    .regex(/^(([01]\d|2[0-3]):[0-5]\d)?$/, 'Arrival time must be HH:MM')
    .optional()
    .nullable()
    .or(z.literal('')),
  returnDate: z
    .string()
    .trim()
    .regex(/^(\d{4}-\d{2}-\d{2})?$/, 'Return date must be YYYY-MM-DD')
    .optional()
    .nullable()
    .or(z.literal('')),
  returnDepartureTime: z
    .string()
    .trim()
    .regex(/^(([01]\d|2[0-3]):[0-5]\d)?$/, 'Return departure time must be HH:MM')
    .optional()
    .nullable()
    .or(z.literal('')),
  returnArrivalTime: z
    .string()
    .trim()
    .regex(/^(([01]\d|2[0-3]):[0-5]\d)?$/, 'Return arrival time must be HH:MM')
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
    .regex(/^\d*$/, 'Return flight number must be digits only')
    .max(6)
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
  cabinClass: z.enum(['economy', 'premium_economy', 'business', 'first']).optional().nullable(),
  fareTier: z.enum(['Basic Economy', 'Standard']).optional().nullable(),
  price: z.number().nonnegative().optional().nullable(),
  nonFareExtrasAmount: z.number().nonnegative('Non-fare extras cannot be negative').optional().nullable(),
  currency: z.string().trim().max(50).optional().nullable().or(z.literal('')),
  isPoints: z.number().int().min(0).max(1).optional(),
  taxesAmount: z.number().nonnegative().optional().nullable(),
  taxesCurrency: z.string().trim().toUpperCase().max(10).optional().nullable().or(z.literal('')),
  transactionDate: z
    .string()
    .trim()
    .regex(/^(\d{4}-\d{2}-\d{2})?$/, 'Transaction date must be YYYY-MM-DD')
    .optional()
    .nullable()
    .or(z.literal('')),
  matchedFlightId: z.number().int().positive().optional().nullable(),
  passengers: z
    .number()
    .int()
    .min(1, 'Passengers must be between 1 and 9')
    .max(9, 'Passengers must be between 1 and 9')
    .optional(),
}).superRefine((data, ctx) => {
  if (
    data.isPoints !== 1 &&
    typeof data.price === 'number' &&
    data.price > 0 &&
    typeof data.nonFareExtrasAmount === 'number' &&
    data.nonFareExtrasAmount >= data.price
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['nonFareExtrasAmount'],
      message: 'Non-fare extras must be less than total price paid',
    });
  }
});

export const inboxEmailBulkSchema = z.object({
  action: z.enum(['apply', 'deny']),
  ids: z.array(z.number().int().positive()).min(1, 'Select at least one Inbox email').max(100),
});

export const emlPayloadSchema = z.object({
  rawSource: z
    .string()
    .min(1, 'Email content is required')
    .max(2_097_152, 'Email file exceeds maximum allowed size of 2 MB'),
  fileName: z.string().trim().max(255).optional().nullable(),
});