import { NextRequest, NextResponse } from 'next/server';
import { settingsDb } from '@/db/settings';
import { sendDiscordWebhook, sendSlackWebhook, sendGenericWebhook, sendSmtpEmail } from '@/services/notifications';
import { requireApiAuth } from '@/services/auth/apiGuard';
import { testNotificationSchema } from '@/utils/validation';

export async function POST(req: NextRequest) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  try {
    const body = await req.json().catch(() => ({}));
    const parsed = testNotificationSchema.safeParse(body);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message || 'Invalid notification test parameters.';
      return NextResponse.json({ error: msg }, { status: 400 });
    }

    const input = parsed.data;
    const stored = settingsDb.get();

    const title = 'FlightSentry Test Notification';
    const message = 'Success! Your notification channel is configured properly. FlightSentry will dispatch price drop alerts here.';
    const htmlMessage = '<p><strong>Success!</strong> Your notification channel is configured properly. FlightSentry will dispatch price drop alerts here.</p>';

    if (input.channel === 'discord') {
      const webhookUrl = (input.discordWebhookUrl || stored.discordWebhookUrl || '').trim();
      if (!webhookUrl) {
        return NextResponse.json({ error: 'Discord Webhook URL is required.' }, { status: 400 });
      }
      const res = await sendDiscordWebhook(webhookUrl, title, message);
      if (!res.success) return NextResponse.json({ error: res.error }, { status: 400 });
      return NextResponse.json({ success: true });
    }

    if (input.channel === 'slack') {
      const webhookUrl = (input.slackWebhookUrl || stored.slackWebhookUrl || '').trim();
      if (!webhookUrl) {
        return NextResponse.json({ error: 'Slack Webhook URL is required.' }, { status: 400 });
      }
      const res = await sendSlackWebhook(webhookUrl, title, message);
      if (!res.success) return NextResponse.json({ error: res.error }, { status: 400 });
      return NextResponse.json({ success: true });
    }

    if (input.channel === 'generic') {
      const url = (
        input.genericWebhookUrl ||
        input.appriseUrl ||
        stored.genericWebhookUrl ||
        stored.appriseUrl ||
        ''
      ).trim();
      if (!url) {
        return NextResponse.json({ error: 'Generic Webhook URL is required.' }, { status: 400 });
      }
      const res = await sendGenericWebhook(url, title, message);
      if (!res.success) return NextResponse.json({ error: res.error }, { status: 400 });
      return NextResponse.json({ success: true });
    }

    const targetHost = (input.smtpHost || stored.smtpHost || '').trim();
    const savedHost = (stored.smtpHost || '').trim();
    const hostChanged = Boolean(targetHost && savedHost && targetHost.toLowerCase() !== savedHost.toLowerCase());
    const providedPass = (input.smtpPass || '').trim();

    if (hostChanged && !providedPass && stored.smtpPass) {
      return NextResponse.json(
        { error: 'Please re-enter the SMTP password when testing a different SMTP host.' },
        { status: 400 }
      );
    }

    const smtpConfig = {
      smtpHost: targetHost,
      smtpPort: input.smtpPort ?? stored.smtpPort,
      smtpUser: input.smtpUser || stored.smtpUser,
      smtpPass: providedPass || (hostChanged ? '' : stored.smtpPass),
      smtpFrom: input.smtpFrom || stored.smtpFrom,
      smtpTo: input.smtpTo || stored.smtpTo,
    };

    const res = await sendSmtpEmail(smtpConfig, title, message, htmlMessage);
    if (!res.success) return NextResponse.json({ error: res.error }, { status: 400 });
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Failed to dispatch test notification' }, { status: 500 });
  }
}