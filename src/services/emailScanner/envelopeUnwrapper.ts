import { simpleParser } from 'mailparser';
import { normalizeMessageId } from './deduplicator';

export interface UnwrappedEmailEnvelope {
  messageId: string | null;
  subject: string | null;
  fromAddress: string | null;
  emailDate: string | null;
  htmlBody: string;
  textBody: string;
  icsPayloads: string[];
  unwrappedRfc822: boolean;
}

export function isFlightSentrySelfEmail(
  fromAddress: string | null | undefined,
  subject: string | null | undefined,
  configuredSmtpFrom: string | null | undefined
): boolean {
  const cleanSubject = (subject || '').trim();
  if (/^FlightSentry\s+(?:Email\s+Detected|Price\s+(?:Drop|Increase|Surge)|Alert)\b/i.test(cleanSubject)) {
    return true;
  }
  const cleanFrom = (fromAddress || '').trim().toLowerCase();
  const cleanSmtpFrom = (configuredSmtpFrom || '').trim().toLowerCase();
  if (cleanFrom && cleanSmtpFrom && cleanFrom.includes(cleanSmtpFrom)) {
    return true;
  }
  return false;
}

function extractInlineCalendarPayloadsFromText(decodedText: string): string[] {
  if (!decodedText || !decodedText.includes('BEGIN:VCALENDAR')) {
    return [];
  }
  const payloads: string[] = [];
  const vcalRegex = /BEGIN:VCALENDAR[\s\S]*?END:VCALENDAR/gi;
  let match: RegExpExecArray | null;
  while ((match = vcalRegex.exec(decodedText)) !== null) {
    payloads.push(match[0]);
  }
  return payloads;
}

export async function unwrapEmailEnvelope(
  rawSource: Buffer,
  depth = 0
): Promise<UnwrappedEmailEnvelope> {
  const parsed = await simpleParser(rawSource);

  const messageId = normalizeMessageId(parsed.messageId);
  const subject = parsed.subject ? parsed.subject.trim() : null;
  const fromAddress = parsed.from?.value?.[0]?.address
    ? parsed.from.value[0].address.trim()
    : parsed.from?.text
    ? parsed.from.text.trim()
    : null;
  const emailDate =
    parsed.date instanceof Date && !Number.isNaN(parsed.date.getTime())
      ? parsed.date.toISOString()
      : null;

  const htmlBody = typeof parsed.html === 'string' ? parsed.html : '';
  const textBody = typeof parsed.text === 'string' ? parsed.text : '';

  const icsPayloads: string[] = [];
  let rfc822Buffer: Buffer | null = null;

  for (const att of parsed.attachments || []) {
    const ctype = (att.contentType || '').toLowerCase();
    const fname = (att.filename || '').toLowerCase();

    if (
      (ctype.startsWith('text/calendar') ||
        ctype.startsWith('application/ics') ||
        fname.endsWith('.ics')) &&
      Buffer.isBuffer(att.content)
    ) {
      const decoded = att.content.toString('utf8').trim();
      if (decoded) {
        icsPayloads.push(decoded);
      }
    } else if (
      (ctype.startsWith('message/rfc822') || fname.endsWith('.eml')) &&
      Buffer.isBuffer(att.content) &&
      !rfc822Buffer
    ) {
      rfc822Buffer = att.content;
    }
  }

  // Fallback only to mailparser's decoded text body when a calendar block is pasted inline
  if (icsPayloads.length === 0 && textBody) {
    const inlineCalendars = extractInlineCalendarPayloadsFromText(textBody);
    icsPayloads.push(...inlineCalendars);
  }

  // Recursively unwrap forwarded message/rfc822 (.eml) attachments
  if (rfc822Buffer && depth < 3) {
    try {
      const inner = await unwrapEmailEnvelope(rfc822Buffer, depth + 1);
      return {
        messageId: inner.messageId || messageId,
        subject: inner.subject || subject,
        fromAddress: inner.fromAddress || fromAddress,
        emailDate: inner.emailDate || emailDate,
        htmlBody: inner.htmlBody || htmlBody,
        textBody: inner.textBody || textBody,
        icsPayloads: [...inner.icsPayloads, ...icsPayloads],
        unwrappedRfc822: true,
      };
    } catch {
      // Fall back to outer envelope if nested RFC 822 payload is malformed
    }
  }

  return {
    messageId,
    subject,
    fromAddress,
    emailDate,
    htmlBody,
    textBody,
    icsPayloads,
    unwrappedRfc822: false,
  };
}