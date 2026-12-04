import { postJsonWebhook } from './sharedWebhook';

export const sendDiscordWebhook = async (
  webhookUrl: string,
  title: string,
  body: string
): Promise<{ success: boolean; error?: string }> => {
  const payload = {
    embeds: [
      {
        title,
        description: body,
        color: 3719416, // Slate / Sky accent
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