import { z } from 'zod';
import { parseNotificationChoices } from '../notificationChoices';
import { commaSeparatedAirlinesOrAlliancesSchema, discordWebhookUrlSchema, genericWebhookUrlSchema, HHMM_TIME_REGEX, safeHttpUrlSchema, scraperApiKeySchema, scraperUrlSchema, slackWebhookUrlSchema, smtpHostSchema } from './common';

export const manualUsageSchema = z.discriminatedUnion('mode', [
  z.object({
    provider: z.enum(['serpapi', 'searchapi']),
    mode: z.literal('increment'),
    value: z.number().int().min(1).max(10000).optional().default(1),
  }),
  z.object({
    provider: z.enum(['serpapi', 'searchapi']),
    mode: z.literal('set'),
    value: z.number().int().min(0).max(1000000),
  }),
]);

export const testScraperSchema = z.object({
  openfareScraperUrl: scraperUrlSchema,
  openfareScraperApiKey: scraperApiKeySchema,
});

export const testProviderKeySchema = z.object({
  provider: z.enum(['serpapi', 'searchapi']),
  apiKey: z.string().trim().max(512).optional().nullable().or(z.literal('')),
});

export const testNotificationSchema = z.object({
  channel: z.enum(['discord', 'slack', 'generic', 'smtp']),
  discordWebhookUrl: discordWebhookUrlSchema,
  slackWebhookUrl: slackWebhookUrlSchema,
  genericWebhookUrl: genericWebhookUrlSchema,
  smtpHost: smtpHostSchema,
  smtpPort: z.number().int().min(1).max(65535).optional().nullable(),
  smtpUser: z.string().max(255).optional().nullable().or(z.literal('')),
  smtpPass: z.string().max(512).optional().nullable().or(z.literal('')),
  smtpFrom: z.string().max(255).optional().nullable().or(z.literal('')),
  smtpTo: z.string().max(255).optional().nullable().or(z.literal('')),
});

export const settingsSchema = z.object({
  serpApiKey: z.string().optional().nullable().or(z.literal('')),
  searchApiKey: z.string().optional().nullable().or(z.literal('')),
  notificationsEnabled: z.number().min(0).max(1).optional(),
  discordEnabled: z.number().min(0).max(1).optional(),
  discordWebhookUrl: discordWebhookUrlSchema,
  slackEnabled: z.number().min(0).max(1).optional(),
  slackWebhookUrl: slackWebhookUrlSchema,
  genericWebhookEnabled: z.number().min(0).max(1).optional(),
  genericWebhookUrl: genericWebhookUrlSchema,
  smtpEnabled: z.number().min(0).max(1).optional(),
  serpApiResetDate: z.string().optional().nullable().or(z.literal('')),
  searchApiResetDate: z.string().optional().nullable().or(z.literal('')),
  serpApiResetDay: z.number().int().min(1).max(31).optional().nullable(),
  searchApiResetDay: z.number().int().min(1).max(31).optional().nullable(),
  smtpHost: smtpHostSchema,
  smtpPort: z.number().int().min(1).max(65535).optional().nullable(),
  smtpUser: z.string().optional().nullable().or(z.literal('')),
  smtpPass: z.string().optional().nullable().or(z.literal('')),
  smtpFrom: z.string().optional().nullable().or(z.literal('')),
  smtpTo: z.string().optional().nullable().or(z.literal('')),
  timezone: z.string().min(1),
  circuitBreakerUntil: z.string().optional().nullable(),
  scheduleFarOut: z.number().nonnegative(),
  scheduleStandard: z.number().nonnegative(),
  scheduleFinalStretch: z.number().nonnegative(),
  checkStartTime: z.string().regex(HHMM_TIME_REGEX, 'Must be HH:MM format').optional().default('06:00'),
  minDropDollar: z.number().nonnegative(),
  minDropPercent: z.number().nonnegative(),
  currency: z.string().min(1).max(5).optional(),
  minIncreaseDollar: z.number().nonnegative().optional(),
  minIncreasePercent: z.number().nonnegative().optional(),
  pointsCurrencies: z.union([
    z.string(),
    z.array(z.string()).transform((val) => JSON.stringify(val)),
  ]).optional().nullable(),
  defaultCabinClass: z.enum(['economy', 'premium_economy', 'business', 'first']).optional(),
  defaultFareTier: z.enum(['Basic Economy', 'Standard']).optional(),
  defaultPassengers: z.number().int().min(1).max(9).optional(),
  defaultCarryOnBags: z.number().int().min(0).max(1).optional(),
  defaultCheckedBags: z.number().int().min(0).max(2).optional(),
  defaultEstimateStandardWithBag: z.number().int().min(0).max(1).optional(),
  defaultNoRedeye: z.number().min(0).max(1).optional(),
  defaultMaxStops: z.number().int().min(0).max(2).optional().nullable(),
  defaultIncludedAirlines: commaSeparatedAirlinesOrAlliancesSchema,
  defaultExcludedAirlines: commaSeparatedAirlinesOrAlliancesSchema,
  maxStoredItineraries: z.number().int().min(6).max(24).optional(),
  carrierDiversityEnabled: z.number().min(0).max(1).optional(),
  defaultMaxLayoverMinutes: z.number().int().nonnegative().optional().nullable(),
  defaultExcludedConnectingAirports: z.string().optional().nullable(),
  defaultMaxTotalDurationMinutes: z.number().int().positive().optional().nullable(),
  meteredFlexMultiCreditEnabled: z.number().int().min(0).max(1).optional(),
  serpApiEnabled: z.number().min(0).max(1).optional(),
  searchApiEnabled: z.number().min(0).max(1).optional(),
  openfareScraperEnabled: z.number().min(0).max(1).optional(),
  openfareScraperUrl: scraperUrlSchema,
  openfareScraperApiKey: scraperApiKeySchema,
  serpApiQuota: z.number().min(0).optional(),
  searchApiQuota: z.number().min(0).optional(),
  serpApiQuotaMode: z.enum(['monthly', 'one-time']).optional(),
  searchApiQuotaMode: z.enum(['monthly', 'one-time']).optional(),
  serpApiPaused: z.number().min(0).max(1).optional(),
  searchApiPaused: z.number().min(0).max(1).optional(),
  openfareScraperPaused: z.number().min(0).max(1).optional(),
  globalPause: z.number().min(0).max(1),
  githubSyncEnabled: z.number().min(0).max(1).optional(),
  pastFlightRetentionDays: z.number().int().min(1).max(3650).optional().nullable(),
  emailScannerEnabled: z.number().min(0).max(1).optional(),
  emailScannerPollIntervalMinutes: z.number().int().min(5).max(1440).optional(),
  emailScannerNotifyEnabled: z.number().min(0).max(1).optional(),
  appBaseUrl: safeHttpUrlSchema.transform((val) => val.replace(/\/+$/, '')).optional().nullable().or(z.literal('')),
  onboardingCompleted: z.number().int().min(0).max(1).optional(),
  timeFormat: z.enum(['12h', '24h']).optional(),
  autoOpenHistoryOnAddAutomated: z.number().int().min(0).max(1).optional(),
  autoOpenHistoryOnAddManual: z.number().int().min(0).max(1).optional(),
  notificationChoices: z
    .string()
    .max(2000)
    .transform((val) => JSON.stringify(parseNotificationChoices(val)))
    .optional(),
  recoveryAlertsEnabled: z.number().int().min(0).max(1).optional(),
});

export const settingsPatchSchema = settingsSchema.partial();

export const announcementItemSchema = z.object({
  id: z.string().trim().min(1).max(128),
  active: z.boolean(),
  severity: z.enum(['info', 'warning']).default('info'),
  security: z.boolean().optional(),
  title: z.string().trim().min(1).max(200),
  message: z.string().trim().min(1).max(2000),
  linkUrl: safeHttpUrlSchema.optional().nullable(),
  linkText: z.string().trim().max(80).optional().nullable(),
  expiresAt: z
    .string()
    .refine((val) => !Number.isNaN(Date.parse(val)), 'expiresAt must be a valid ISO date string')
    .optional()
    .nullable(),
  maxVersion: z
    .string()
    .regex(/^v?\d+\.\d+\.\d+$/, 'maxVersion must be numeric SemVer X.Y.Z')
    .optional()
    .nullable(),
});

export const announcementsFileSchema = z.array(announcementItemSchema).max(50);

export const bannerDismissSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('update'),
    version: z.string().regex(/^\d+\.\d+\.\d+$/, 'Version must be X.Y.Z'),
    mode: z.enum(['24h', 'forever']),
  }),
  z.object({
    type: z.literal('announcement'),
    id: z.string().trim().min(1).max(128),
  }),
]);