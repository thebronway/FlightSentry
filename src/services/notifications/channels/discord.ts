import type { AlertTone } from '../templates/alertLayout';
import { postJsonWebhook } from './sharedWebhook';

// Discord rejects the whole message when an embed is over these lengths
const MAX_TITLE_LENGTH = 256;
const MAX_DESCRIPTION_LENGTH = 4096;

const TONE_COLORS: Record<AlertTone, number> = {
  positive: 0x10b981,
  negative: 0xf43f5e,
  info: 0x0ea5e9,
  warning: 0xf59e0b,
};

/** Shortens text at the end of a line, so a link is never cut in half. */
export function trimToLength(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 2);
  const lastBreak = cut.lastIndexOf('\n');
  return `${lastBreak > 0 ? cut.slice(0, lastBreak) : cut}\n…`;
}

export const sendDiscordWebhook = async (
  webhookUrl: string,
  title: string,
  body: string,
  tone: AlertTone = 'info'
): Promise<{ success: boolean; error?: string }> => {
  const payload = {
    embeds: [
      {
        title: trimToLength(title, MAX_TITLE_LENGTH),
        description: trimToLength(body, MAX_DESCRIPTION_LENGTH),
        color: TONE_COLORS[tone],
        footer: { text: 'FlightSentry' },
        timestamp: new Date().toISOString(),
      },
    ],
  };

  return postJsonWebhook(webhookUrl, payload, {
    label: 'Discord',
    accept204: true,
  });
};
