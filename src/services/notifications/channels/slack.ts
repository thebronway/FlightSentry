import { postJsonWebhook } from './sharedWebhook';

const escapeSlack = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Slack uses its own format: `*bold*` and `<url|label>` instead of Markdown. */
export function toSlackText(markdown: string): string {
  return escapeSlack(markdown)
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<$2|$1>')
    .replace(/\*\*(.+?)\*\*/g, '*$1*');
}

export const sendSlackWebhook = async (
  webhookUrl: string,
  title: string,
  body: string
): Promise<{ success: boolean; error?: string }> => {
  const payload = {
    text: `*${escapeSlack(title)}*\n\n${toSlackText(body)}`,
  };

  return postJsonWebhook(webhookUrl, payload, {
    label: 'Slack',
    accept204: false,
  });
};
