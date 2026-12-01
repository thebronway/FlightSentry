import { Settings } from '@/types';

export const SETTINGS_SECRET_FIELDS = [
  'serpApiKey',
  'searchApiKey',
  'openfareScraperApiKey',
  'smtpPass',
  'discordWebhookUrl',
  'slackWebhookUrl',
  'genericWebhookUrl',
  'appriseUrl',
] as const;

export type SettingsSecretField = (typeof SETTINGS_SECRET_FIELDS)[number];

export const SECRET_MASK_PLACEHOLDER = '••••••••••••';

function hasNonEmptyValue(val?: string | null): boolean {
  return Boolean(val && val.trim().length > 0);
}

export function maskWebhookUrl(rawUrl?: string | null): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.pathname.startsWith('/api/webhooks/')) {
      return `${parsed.origin}/api/webhooks/••••••••`;
    }
    if (parsed.pathname.startsWith('/services/')) {
      return `${parsed.origin}/services/••••••••`;
    }
    return `${parsed.origin}/••••••••`;
  } catch {
    return SECRET_MASK_PLACEHOLDER;
  }
}

/**
 * Strips raw secrets from Settings before returning to client APIs or serializing into RSC HTML,
 * replacing them with empty strings and boolean `has*` indicators.
 */
export function sanitizeSettingsForClient(settings: Settings): Settings {
  const hasSerpApiKey = hasNonEmptyValue(settings.serpApiKey);
  const hasSearchApiKey = hasNonEmptyValue(settings.searchApiKey);
  const hasOpenfareScraperApiKey = hasNonEmptyValue(settings.openfareScraperApiKey);
  const hasSmtpPass = hasNonEmptyValue(settings.smtpPass);
  const hasDiscordWebhookUrl = hasNonEmptyValue(settings.discordWebhookUrl);
  const hasSlackWebhookUrl = hasNonEmptyValue(settings.slackWebhookUrl);
  const genericRaw = settings.genericWebhookUrl || settings.appriseUrl;
  const hasGenericWebhookUrl = hasNonEmptyValue(genericRaw);

  return {
    ...settings,
    serpApiKey: '',
    searchApiKey: '',
    openfareScraperApiKey: '',
    smtpPass: '',
    discordWebhookUrl: '',
    slackWebhookUrl: '',
    genericWebhookUrl: '',
    appriseUrl: '',
    hasSerpApiKey,
    hasSearchApiKey,
    hasOpenfareScraperApiKey,
    hasSmtpPass,
    hasDiscordWebhookUrl,
    hasSlackWebhookUrl,
    hasGenericWebhookUrl,
    maskedDiscordWebhookUrl: maskWebhookUrl(settings.discordWebhookUrl),
    maskedSlackWebhookUrl: maskWebhookUrl(settings.slackWebhookUrl),
    maskedGenericWebhookUrl: maskWebhookUrl(genericRaw),
  };
}

/**
 * Resolves an incoming secret field value against the stored plaintext value:
 * - `undefined`: field not supplied -> preserve existing
 * - `null`: explicit clear -> return `null`
 * - `''` or mask placeholder: preserve existing secret so unrelated saves do not wipe credentials
 * - any other non-empty string: return trimmed new plaintext
 */
export function resolveSecretUpdateValue(
  incoming: string | null | undefined,
  existingPlaintext: string | null | undefined
): string | null {
  if (incoming === undefined) {
    return existingPlaintext ?? null;
  }
  if (incoming === null) {
    return null;
  }
  const trimmed = incoming.trim();
  if (!trimmed || trimmed === SECRET_MASK_PLACEHOLDER) {
    return existingPlaintext ?? null;
  }
  return trimmed;
}