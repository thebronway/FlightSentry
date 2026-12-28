import { afterEach, describe, it, expect, vi } from 'vitest';
import { sendDiscordWebhook, trimToLength } from '@/services/notifications/channels/discord';
import { sendSlackWebhook, toSlackText } from '@/services/notifications/channels/slack';
import { toPlainText } from '@/services/notifications/channels/smtp';

const mockFetch = () => {
  const fetchMock = vi.fn(async (_url: string, _init: { body: string }) => new Response('ok', { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
  return () => JSON.parse(fetchMock.mock.calls[0][1].body);
};

afterEach(() => vi.unstubAllGlobals());

describe('Slack format', () => {
  it('converts bold text and links, and escapes special characters', () => {
    expect(toSlackText('**Was:** A & B [Open](https://x.example/a?b=1&c=2)')).toBe(
      '*Was:* A &amp; B <https://x.example/a?b=1&amp;c=2|Open>'
    );
    expect(toSlackText('<!channel>')).toBe('&lt;!channel&gt;');
  });

  it('is used for the message sent', async () => {
    const sent = mockFetch();
    await sendSlackWebhook('https://hooks.slack.com/services/x', 'Title', '**Bold**');
    expect(sent().text).toBe('*Title*\n\n*Bold*');
  });
});

describe('Discord limits', () => {
  it('cuts long text at a line end', () => {
    expect(trimToLength('short', 10)).toBe('short');
    expect(trimToLength('line one\nline two', 14)).toBe('line one\n…');
  });

  it('keeps the title and description within the limits', async () => {
    const sent = mockFetch();
    await sendDiscordWebhook('https://discord.com/api/webhooks/x', 'T'.repeat(400), 'row\n'.repeat(3000));
    const [embed] = sent().embeds;
    expect(embed.title.length).toBeLessThanOrEqual(256);
    expect(embed.description.length).toBeLessThanOrEqual(4096);
  });
});

it('turns Markdown into plain text for email', () => {
  expect(toPlainText('**Date:** Today\n[Open](https://x.example/a)')).toBe('Date: Today\nOpen: https://x.example/a');
});
