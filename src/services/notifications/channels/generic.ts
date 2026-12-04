import { postJsonWebhook } from './sharedWebhook';

export const sendGenericWebhook = async (
  webhookUrl: string,
  title: string,
  body: string
): Promise<{ success: boolean; error?: string }> => {
  const payload = {
    title,
    body,
    message: body,
    format: 'markdown',
    type: 'info',
    timestamp: new Date().toISOString(),
  };

  return postJsonWebhook(webhookUrl, payload, {
    label: 'Generic Webhook',
    usePinnedFetch: true,
    accept204: true,
  });
};