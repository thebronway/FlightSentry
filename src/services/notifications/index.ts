import { Flight, Settings, InboxEmailItem, ScheduleAlert } from '@/types';
import { AlertType, isAlertChosen, NOTIFICATION_CHANNELS } from '@/utils/notificationChoices';
import { ChannelDispatchResult, NotificationChannel } from './types';
import { sendDiscordWebhook } from './channels/discord';
import { sendSlackWebhook } from './channels/slack';
import { sendGenericWebhook } from './channels/generic';
import { sendSmtpEmail } from './channels/smtp';
import type { AlertPayload } from './templates/alertLayout';
import type { PriceAlertDetails } from './templates/priceAlert';
import { formatPriceDropAlert } from './templates/priceDropAlert';
import { formatPriceIncreaseAlert } from './templates/priceIncreaseAlert';
import { formatInboxEmailAlert } from './templates/inboxEmailAlert';
import { formatScheduleChangeAlert } from './templates/scheduleChangeAlert';

export * from './types';
export * from './channels/discord';
export * from './channels/slack';
export * from './channels/generic';
export * from './channels/smtp';
export * from './templates/priceDropAlert';
export * from './templates/priceIncreaseAlert';
export * from './templates/inboxEmailAlert';
export * from './templates/scheduleChangeAlert';
export * from './templates/testAlert';

export interface RecipientOptions {
  /** Leaves out channels that have this alert type on, because they already got the news. */
  skipIfChosen?: AlertType;
}

function isChannelReady(settings: Settings, channel: NotificationChannel): boolean {
  switch (channel) {
    case 'discord':
      return settings.discordEnabled === 1 && Boolean(settings.discordWebhookUrl);
    case 'slack':
      return settings.slackEnabled === 1 && Boolean(settings.slackWebhookUrl);
    case 'generic':
      return settings.genericWebhookEnabled === 1 && Boolean(settings.genericWebhookUrl);
    case 'smtp':
      return settings.smtpEnabled === 1 && Boolean(settings.smtpHost);
  }
}

function sendToChannel(
  settings: Settings,
  channel: NotificationChannel,
  { title, body, htmlBody, tone }: AlertPayload
): Promise<{ success: boolean; error?: string }> {
  switch (channel) {
    case 'discord':
      return sendDiscordWebhook(settings.discordWebhookUrl!, title, body, tone);
    case 'slack':
      return sendSlackWebhook(settings.slackWebhookUrl!, title, body);
    case 'generic':
      return sendGenericWebhook(settings.genericWebhookUrl!, title, body);
    case 'smtp':
      return sendSmtpEmail(settings, title, body, htmlBody);
  }
}

function getRecipients(settings: Settings, types: AlertType[], options?: RecipientOptions): NotificationChannel[] {
  if (settings.notificationsEnabled === 0) return [];
  const skip = options?.skipIfChosen;
  return NOTIFICATION_CHANNELS.filter(
    (channel) =>
      isChannelReady(settings, channel) &&
      types.some((type) => isAlertChosen(settings, channel, type)) &&
      !(skip && isAlertChosen(settings, channel, skip))
  );
}

/** Whether any enabled channel would receive an alert of these types. */
export const hasRecipients = (settings: Settings, types: AlertType[], options?: RecipientOptions): boolean =>
  getRecipients(settings, types, options).length > 0;

/**
 * Sends an alert to every enabled channel that has one of its types turned on. A combined alert
 * lists more than one type and is sent once to each channel. Returns true if any channel took it.
 */
export const sendNotification = async (
  settings: Settings,
  types: AlertType | AlertType[],
  alert: AlertPayload,
  options?: RecipientOptions
): Promise<boolean> => {
  if (settings.notificationsEnabled === 0) return false;
  if (!NOTIFICATION_CHANNELS.some((channel) => isChannelReady(settings, channel))) {
    console.warn('[NotificationDispatcher] No active notification channels configured.');
    return false;
  }

  const recipients = getRecipients(settings, Array.isArray(types) ? types : [types], options);
  const results = await Promise.all(
    recipients.map(
      async (channel): Promise<ChannelDispatchResult> => ({
        channel,
        ...(await sendToChannel(settings, channel, alert)),
      })
    )
  );

  for (const r of results) {
    if (r.success) {
      console.log(`[NotificationDispatcher] Successfully dispatched via ${r.channel}`);
    } else {
      console.error(`[NotificationDispatcher] Channel ${r.channel} failed:`, r.error);
    }
  }

  return results.some((r) => r.success);
};

export const sendPriceDropAlert = async (
  settings: Settings,
  flight: Flight,
  newPrice: number,
  details?: PriceAlertDetails
): Promise<void> => {
  if (settings.notificationsEnabled === 0 || flight.disableNotifications === 1) return;

  const activeCurrency = settings.currency || 'USD';
  const alert = formatPriceDropAlert(
    flight,
    newPrice,
    details,
    activeCurrency,
    settings.appBaseUrl
  );
  await sendNotification(settings, 'price', alert);
};

export const sendPriceIncreaseAlert = async (
  settings: Settings,
  flight: Flight,
  newPrice: number,
  details?: PriceAlertDetails
): Promise<void> => {
  if (settings.notificationsEnabled === 0 || flight.disableNotifications === 1) return;

  const activeCurrency = settings.currency || 'USD';
  const alert = formatPriceIncreaseAlert(
    flight,
    newPrice,
    details,
    activeCurrency,
    settings.appBaseUrl
  );
  await sendNotification(settings, 'price', alert);
};

export const sendInboxEmailAlert = async (
  settings: Settings,
  items: InboxEmailItem[]
): Promise<boolean> => {
  if (
    settings.notificationsEnabled === 0 ||
    settings.emailScannerNotifyEnabled === 0 ||
    items.length === 0
  ) {
    return false;
  }

  const activeCurrency = settings.currency || 'USD';
  const alert = formatInboxEmailAlert(
    items,
    settings.appBaseUrl,
    activeCurrency
  );
  return sendNotification(settings, 'inbox', alert);
};

export const sendScheduleChangeAlert = async (
  settings: Settings,
  flight: Flight,
  alert: ScheduleAlert
): Promise<boolean> => {
  if (settings.notificationsEnabled === 0 || flight.disableNotifications === 1) return false;

  const payload = formatScheduleChangeAlert(flight, alert, {
    appBaseUrl: settings.appBaseUrl,
    currency: settings.currency || 'USD',
    timeFormat: settings.timeFormat,
  });
  return sendNotification(settings, 'inbox', payload);
};
