import { CabinClass, FareTier, SqlBool } from './flight';

export type QuotaResetMode = 'monthly' | 'one-time';
export type TimeFormat = '12h' | '24h';
export type FallbackStrategyMode = 'sequential-query' | 'balanced-usage' | 'exhaust-quota';

export interface Settings {
  id: number;
  serpApiKey?: string | null;
  searchApiKey?: string | null;
  dataSourceStrategy: string; // e.g., "serpapi,searchapi,openfarescraper"
  notificationsEnabled: SqlBool;
  smtpHost?: string | null;
  smtpPort?: number | null;
  smtpUser?: string | null;
  smtpPass?: string | null;
  smtpFrom?: string | null;
  smtpTo?: string | null;
  timezone: string;
  circuitBreakerUntil?: string | null; // ISO DateTime
  scheduleFarOut: number; // Hours between checks (>90 days)
  scheduleStandard: number; // Hours between checks (14-90 days)
  scheduleFinalStretch: number; // Hours between checks (<14 days)
  checkStartTime: string; // e.g., '06:00' (HH:MM 24h format)
  minDropDollar: number;
  minDropPercent: number;
  currency: string;
  minIncreaseDollar: number;
  minIncreasePercent: number;
  fallbackStrategyMode: FallbackStrategyMode | string;
  meteredFlexMultiCreditEnabled?: SqlBool;
  serpApiEnabled: SqlBool;
  searchApiEnabled: SqlBool;
  openfareScraperEnabled: SqlBool;
  openfareScraperPrioritizeFirst: SqlBool;
  openfareScraperUrl?: string | null;
  openfareScraperApiKey?: string | null;
  serpApiQuota: number;
  searchApiQuota: number;
  serpApiQuotaMode: QuotaResetMode;
  searchApiQuotaMode: QuotaResetMode;
  serpApiUsed: number;
  searchApiUsed: number;
  openfareScraperUsed: number;
  serpApiPaused: SqlBool;
  searchApiPaused: SqlBool;
  openfareScraperPaused: SqlBool;
  roundRobinIndex: number;
  discordEnabled: SqlBool;
  discordWebhookUrl?: string | null;
  slackEnabled: SqlBool;
  slackWebhookUrl?: string | null;
  genericWebhookEnabled: SqlBool;
  genericWebhookUrl?: string | null;
  smtpEnabled: SqlBool;
  serpApiResetDate?: string | null; // YYYY-MM-DD
  searchApiResetDate?: string | null; // YYYY-MM-DD
  serpApiResetDay: number; // Day of the month (1-31)
  searchApiResetDay: number; // Day of the month (1-31)
  pointsCurrencies: string; // JSON-encoded string[]
  globalPause: SqlBool;
  defaultCabinClass: CabinClass;
  defaultFareTier: FareTier;
  defaultPassengers?: number;
  defaultCarryOnBags?: number;
  defaultCheckedBags?: number;
  defaultEstimateStandardWithBag?: SqlBool;
  defaultNoRedeye: SqlBool;
  defaultMaxStops?: number | null;
  defaultIncludedAirlines?: string | null;
  defaultExcludedAirlines?: string | null;
  maxStoredItineraries: number;
  carrierDiversityEnabled: SqlBool;
  defaultMaxLayoverMinutes?: number | null;
  defaultExcludedConnectingAirports?: string | null;
  defaultMaxTotalDurationMinutes?: number | null;
  githubSyncEnabled: SqlBool;
  pastFlightRetentionDays?: number | null;
  emailScannerEnabled: SqlBool;
  emailScannerPollIntervalMinutes: number;
  emailScannerNotifyEnabled: SqlBool;
  appBaseUrl?: string | null;
  onboardingCompleted: SqlBool;
  timeFormat: TimeFormat;
  autoOpenHistoryOnAddAutomated: SqlBool;
  autoOpenHistoryOnAddManual: SqlBool;
  hasSerpApiKey?: boolean;
  hasSearchApiKey?: boolean;
  hasOpenfareScraperApiKey?: boolean;
  hasSmtpPass?: boolean;
  hasDiscordWebhookUrl?: boolean;
  hasSlackWebhookUrl?: boolean;
  hasGenericWebhookUrl?: boolean;
  maskedDiscordWebhookUrl?: string;
  maskedSlackWebhookUrl?: string;
  maskedGenericWebhookUrl?: string;
}