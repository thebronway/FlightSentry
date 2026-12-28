import net from 'net';
import nodemailer from 'nodemailer';
import { Settings } from '@/types';
import { assertSafeResolvedHost } from '@/services/ssrfDnsGuard';

/** The plain text part, for mail apps that do not show HTML. */
export const toPlainText = (markdown: string): string =>
  markdown.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '$1: $2').replace(/\*\*(.+?)\*\*/g, '$1');

export const sendSmtpEmail = async (
  settings: Partial<Settings>,
  title: string,
  body: string,
  htmlBody?: string
): Promise<{ success: boolean; error?: string }> => {
  try {
    if (!settings.smtpHost || !settings.smtpPort || !settings.smtpTo || !settings.smtpFrom) {
      return { success: false, error: 'Incomplete SMTP configuration (Host, Port, From, and To are required)' };
    }

    const originalHost = settings.smtpHost.trim();
    const resolvedRecords = await assertSafeResolvedHost(originalHost);
    const pinnedHost = resolvedRecords[0].address;

    const transporter = nodemailer.createTransport({
      host: pinnedHost,
      port: settings.smtpPort,
      secure: settings.smtpPort === 465,
      tls: net.isIP(originalHost) === 0 ? { servername: originalHost } : undefined,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
      auth: (settings.smtpUser && settings.smtpPass)
        ? { user: settings.smtpUser, pass: settings.smtpPass }
        : undefined,
    });

    await transporter.sendMail({
      from: settings.smtpFrom,
      to: settings.smtpTo,
      subject: title,
      text: toPlainText(body),
      html: htmlBody || body.replace(/\n/g, '<br>'),
    });

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'SMTP send failed' };
  }
};