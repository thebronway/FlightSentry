import type { NotificationChannel } from '@/services/notifications/types';
import type { Settings } from '@/types';

export const NOTIFICATION_CHANNELS: readonly NotificationChannel[] = ['discord', 'slack', 'generic', 'smtp'];

export type AlertType = 'price' | 'inbox' | 'backup' | 'openfarescraper' | 'security' | 'updates';

export interface AlertTypeOption {
  key: AlertType;
  label: string;
  description: string;
  defaultOn: boolean;
}

export const ALERT_TYPES: readonly AlertTypeOption[] = [
  { key: 'price', label: 'Price & Rebook Alerts', description: 'Price drops, increases and rebooking savings.', defaultOn: true },
  { key: 'inbox', label: 'Inbox', description: 'Airline emails and schedule changes to review.', defaultOn: true },
  { key: 'backup', label: 'Backup Source in Use', description: 'Checks are using backup credits, or credits are low.', defaultOn: true },
  { key: 'openfarescraper', label: 'OpenFareScraper Problems', description: 'It cannot be reached, or its search engines are blocked.', defaultOn: true },
  { key: 'security', label: 'Critical Security Updates', description: 'A FlightSentry update fixes a security problem.', defaultOn: true },
  { key: 'updates', label: 'Regular Updates', description: 'A new FlightSentry version is available.', defaultOn: false },
];

/** Only choices that differ from the defaults are stored, so new alert types start at their default. */
export type NotificationChoices = Partial<Record<NotificationChannel, Partial<Record<AlertType, boolean>>>>;

/** Reads stored choices, ignoring unknown channels, unknown alert types and values equal to the default. */
export function parseNotificationChoices(raw: unknown): NotificationChoices {
  let parsed: unknown = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return {};
    }
  }
  if (!parsed || typeof parsed !== 'object') return {};

  const choices: NotificationChoices = {};
  for (const channel of NOTIFICATION_CHANNELS) {
    const stored = (parsed as Record<string, unknown>)[channel];
    if (!stored || typeof stored !== 'object') continue;
    for (const { key, defaultOn } of ALERT_TYPES) {
      const value = (stored as Record<string, unknown>)[key];
      if (typeof value === 'boolean' && value !== defaultOn) {
        choices[channel] = { ...choices[channel], [key]: value };
      }
    }
  }
  return choices;
}

export function isAlertChosen(
  settings: Pick<Settings, 'notificationChoices'>,
  channel: NotificationChannel,
  type: AlertType
): boolean {
  const chosen = parseNotificationChoices(settings.notificationChoices)[channel]?.[type];
  return chosen ?? ALERT_TYPES.some((t) => t.key === type && t.defaultOn);
}

/** Returns the JSON to store after turning one alert type on or off for one channel. */
export function withAlertChoice(
  raw: string | null | undefined,
  channel: NotificationChannel,
  type: AlertType,
  on: boolean
): string {
  const choices = parseNotificationChoices(raw);
  return JSON.stringify(
    parseNotificationChoices({ ...choices, [channel]: { ...choices[channel], [type]: on } })
  );
}

/** Returns the JSON to store after turning every alert type on or off for one channel. */
export function withAllAlertChoices(
  raw: string | null | undefined,
  channel: NotificationChannel,
  on: boolean
): string {
  const all = Object.fromEntries(ALERT_TYPES.map(({ key }) => [key, on]));
  return JSON.stringify(parseNotificationChoices({ ...parseNotificationChoices(raw), [channel]: all }));
}
