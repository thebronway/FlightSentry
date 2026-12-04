import { postJsonWebhook } from './sharedWebhook';

export const sendSlackWebhook = async (
  webhookUrl: string,
  title: string,
  body: string
): Promise<{ success: boolean; error?: string }> => {
  const payload = {
    text: `*${title}*\n\n${body}`,
  };

  return postJsonWebhook(webhookUrl, payload, {
    label: 'Slack',
    accept204: false,
  });
};