import * as cheerio from 'cheerio';
import { extractIsoDatePrefix } from '../../../utils/date';
import { MONTH_MAP } from './constants';

export interface PreprocessedEmail {
  cleanSubject: string;
  effectiveFromAddress: string | null;
  htmlText: string;
  plainText: string;
  combinedText: string;
  transactionDate: string | null;
}

function cleanInvisibleChars(raw: string): string {
  return raw.replace(/[\u00a0\u200b-\u200f\u2028\u2029\u2060\ufeff\u034f\u00ad]/g, ' ');
}

export function stripHtml(html: string): string {
  if (!html || !html.trim()) return '';
  const cleanedHtml = html.replace(/<\?xml[^>]*\?>/gi, '');
  const $ = cheerio.load(cleanedHtml);

  $('script, style, head, title, meta, link, noscript, .preheader').remove();

  $('br').each((_i, el) => {
    $(el).replaceWith('\n');
  });

  $('td, th').each((_i, el) => {
    $(el).append(' | ');
  });

  $('tr, div, p, section, article, li, h1, h2, h3, h4, h5, h6, table, thead, tbody, tfoot').each(
    (_i, el) => {
      $(el).append('\n');
    }
  );

  const rawText = cleanInvisibleChars($.root().text());
  const normalizedLines: string[] = [];

  for (const rawLine of rawText.split(/\r?\n/)) {
    let ln = rawLine.replace(/[ \t]+/g, ' ').trim();
    ln = ln.replace(/(?:\s*\|\s*)+/g, ' | ');
    ln = ln.replace(/^\|\s*|\s*\|$/g, '').trim();
    if (ln && !/^[\s|·•-]+$/.test(ln)) {
      normalizedLines.push(ln);
    }
  }

  return normalizedLines.join('\n');
}

export function extractForwardedSender(text: string): string | null {
  const match = text.match(
    /(?:forwarded\s+message|original\s+message)[\s\S]{0,400}?\bFrom:\s*(?:[^<\n]*<)?([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})>?/i
  );
  return match ? match[1].trim().toLowerCase() : null;
}

export function stripForwardWrapper(text: string): string {
  return text.replace(
    /-{2,}\s*(?:Forwarded|Original)\s+[Mm]essage\s*-{2,}[\s\S]{0,600}?\bTo:\s*(?:[^\n<>]*<[^>\n]+>|[^\s\n]+@[^\s\n]+)(?:\s*\bSubject:\s*[^\n]+)?/g,
    ' '
  );
}

export function extractTransactionDateFromText(
  text: string,
  emailDate?: string | null
): string | null {
  // 1. Explicit Month-Name DD, YYYY preceded by transaction/cancellation keyword
  const labeledMonthFirst = text.match(
    /\b(?:purchase\s*date|booking\s*date|date\s*of\s*purchase|issued|issue\s*date|charged\b[^.\n]{0,80}?\bon|cancel(?:l)?ed\s+on)\s*[:|#-]?\s*(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s+(\d{1,2}),?\s+(20\d{2})\b/i
  );
  if (labeledMonthFirst) {
    const mm = MONTH_MAP[labeledMonthFirst[1].toLowerCase()];
    if (mm) {
      return `${labeledMonthFirst[3]}-${mm}-${labeledMonthFirst[2].padStart(2, '0')}`;
    }
  }

  // 2. Explicit DD Month-Name YYYY preceded by transaction/cancellation keyword
  const labeledDayFirst = text.match(
    /\b(?:purchase\s*date|booking\s*date|date\s*of\s*purchase|issued|issue\s*date|charged\b[^.\n]{0,80}?\bon|cancel(?:l)?ed\s+on)\s*[:|#-]?\s*(\d{1,2})\s*(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s*(20\d{2})\b/i
  );
  if (labeledDayFirst) {
    const mm = MONTH_MAP[labeledDayFirst[2].toLowerCase()];
    if (mm) {
      return `${labeledDayFirst[3]}-${mm}-${labeledDayFirst[1].padStart(2, '0')}`;
    }
  }

  // 3. Compact airline receipt date (e.g., "Issue Date: 10AUG26")
  const compactDate = text.match(
    /\b(?:issue\s*date|purchase\s*date|date\s*of\s*issue)\s*[:|#-]?\s*(\d{2})(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)(\d{2})\b/i
  );
  if (compactDate) {
    const mm = MONTH_MAP[compactDate[2].toLowerCase()];
    if (mm) {
      return `20${compactDate[3]}-${mm}-${compactDate[1]}`;
    }
  }

  // 4. Generic cancellation header date (e.g., "Reservation cancellation ... September 14, 2026")
  const cancelHeaderDate = text.match(
    /\bcancel(?:l)?(?:ed|ation)\b[\s\S]{0,80}?\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s+(\d{1,2}),?\s+(20\d{2})\b/i
  );
  if (cancelHeaderDate) {
    const mm = MONTH_MAP[cancelHeaderDate[1].toLowerCase()];
    if (mm) {
      return `${cancelHeaderDate[3]}-${mm}-${cancelHeaderDate[2].padStart(2, '0')}`;
    }
  }

  // 5. Fallback to the email header Date
  return extractIsoDatePrefix(emailDate);
}

export function preprocessEmailContent(params: {
  fromAddress?: string | null;
  subject?: string | null;
  emailDate?: string | null;
  textBody?: string | null;
  htmlBody?: string | null;
}): PreprocessedEmail {
  const rawSubject = (params.subject || '').trim();
  const cleanSubject = rawSubject.replace(/^(?:(?:fwd?|re)\s*:\s*)+/i, '').trim();

  const rawPlain = cleanInvisibleChars((params.textBody || '').trim());
  const cleanedPlain = rawPlain.replace(
    /^\s*\[?\s*\{\s*"@context"\s*:\s*"https?:\/\/schema\.org"[\s\S]*?\}\s*\]?\s*$/gm,
    ' '
  );
  const rawHtmlText = params.htmlBody ? stripHtml(params.htmlBody) : '';

  const forwardedSender =
    extractForwardedSender(cleanedPlain) || extractForwardedSender(rawHtmlText);
  const effectiveFromAddress = forwardedSender || (params.fromAddress || '').trim() || null;

  const plainText = stripForwardWrapper(cleanedPlain)
    .split(/\r?\n/)
    .map((ln) => ln.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
  const htmlText = stripForwardWrapper(rawHtmlText)
    .split(/\r?\n/)
    .map((ln) => ln.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');

  const parts = [cleanSubject];
  if (htmlText) parts.push(htmlText);
  if (plainText && plainText !== htmlText) parts.push(plainText);
  const combinedText = parts.filter(Boolean).join('\n');

  const transactionDate = extractTransactionDateFromText(combinedText, params.emailDate);

  return {
    cleanSubject,
    effectiveFromAddress,
    htmlText,
    plainText,
    combinedText,
    transactionDate,
  };
}

const ITINERARY_END_BOUNDARY_REGEX =
  /\b(?:summary\s+of\s+airfare\s+charges|airfare\s+charges|payment\s+details|payment\s+summary|your\s+payment|fare\s+summary|fare\s+breakdown|price\s+summary|receipt\s+details|flight\s+receipt|bag\s+allowance|baggage\s+information|additional\s+information|terms\s+and\s+conditions|terms\s*&\s*conditions|change\/cancel\s+policy|bag\s+charges)\b/i;

function sliceItineraryFromIndex(text: string, startIdx: number): string {
  const tail = text.slice(startIdx);
  const endMatch = tail.match(ITINERARY_END_BOUNDARY_REGEX);
  const endIdx =
    endMatch && endMatch.index !== undefined
      ? startIdx + endMatch.index
      : Math.min(text.length, startIdx + 3600);
  return text.slice(startIdx, endIdx);
}

export function extractItineraryWindow(text: string): string {
  // 1. Prefer an explicit standalone itinerary section heading over top summary/teaser banners
  const headingMatch = text.match(
    /(?:^|\n)\s*(?:your\s+)?(?:flight\s+itinerary|itinerary\s+details|trip\s+details|flight\s+details|flight\s+segments)\s*[:|-]?\s*(?=\n|$)/im
  );
  if (headingMatch && headingMatch.index !== undefined) {
    const headingIdx =
      headingMatch[0].startsWith('\n') ? headingMatch.index + 1 : headingMatch.index;
    const candidateWindow = sliceItineraryFromIndex(text, headingIdx);
    if (candidateWindow.trim().length > 40) {
      return candidateWindow;
    }
  }

  // 2. Fallback to inline keywords or route pairs
  const startMatch = text.match(
    /\b(?:flight\s+itinerary|itinerary\s+details|trip\s+details|flight\s+details|flight\s+segments|passenger\s+info|[A-Z]{3}\s*(?:->|→|▶|▸|►|➔|➜|➝|➞|➡|⇒|to|\/)\s*[A-Z]{3})\b/i
  );
  if (!startMatch || startMatch.index === undefined) return '';

  return sliceItineraryFromIndex(text, startMatch.index);
}

export function extractPaymentWindow(text: string): string {
  const payStart = text.match(
    /\b(?:payment\s+details|payment\s+summary|your\s+payment|fare\s+summary|fare\s+breakdown|price\s+summary|receipt\s+details|flight\s+receipt|purchase\s+summary|your\s+purchase|airfare\s+charges)\b/i
  );
  if (!payStart || payStart.index === undefined) {
    return text;
  }

  const tail = text.slice(payStart.index);
  const payEnd = tail.match(
    /\b(?:terms\s+and\s+conditions|terms\s*&\s*conditions|important\s+notices|checked\s+bag|bag\s+allowance|baggage\s+information|bag\s+charges|flight\s+details)\b/i
  );
  return payEnd && payEnd.index !== undefined ? tail.slice(0, payEnd.index) : tail.slice(0, 1600);
}

export function segmentItineraryBlocks(itineraryText: string): string[] {
  if (!itineraryText || !itineraryText.trim()) return [];

  // Strip compact seat-assignment summary tables before segmenting leg blocks
  const cleaned = itineraryText.replace(
    /\bFLIGHT\s*\|\s*SEAT\b[\s\S]{0,250}?(?=\b(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun),?\s+\d{1,2}\s*[A-Z]{3}\b|\bFlight\s+\d+\b)/i,
    ''
  );

  // Split segments structurally on numbered leg headers or day-of-week + date section headers
  const anchorRegex =
    /(?:^|\n)(?=(?:Flight\s+\d+\s*(?:of\s+\d+\b|[·•.:|-])|(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*,?\s+(?:\d{1,2}\s*[A-Za-z]{3,9}|[A-Za-z]{3,9}\s+\d{1,2})(?:\s*,?\s*20\d{2})?\s*(?:\||$)))/gi;

  const splitByRegex = (source: string, regex: RegExp, minGap: number): string[] => {
    const idxs: number[] = [];
    let match: RegExpExecArray | null;
    while ((match = regex.exec(source)) !== null) {
      const idx = match.index === 0 ? 0 : match.index + 1;
      if (idxs.length === 0 || idx - idxs[idxs.length - 1] > minGap) {
        idxs.push(idx);
      }
      if (match[0].length === 0) {
        regex.lastIndex += 1;
      }
    }
    if (idxs.length <= 1) return [source.trim()];
    const out: string[] = [];
    for (let i = 0; i < idxs.length; i++) {
      const start = idxs[i];
      const end = i + 1 < idxs.length ? idxs[i + 1] : source.length;
      const piece = source.slice(start, end).trim();
      if (piece.length > 15) out.push(piece);
    }
    return out.length > 0 ? out : [source.trim()];
  };

  const primarySegments = splitByRegex(cleaned, anchorRegex, 25);

  // Secondary split for connecting flights grouped under a single date header
  // (excludes ordinal leg headers like "Flight 1 · Wed Jun 02" or "Flight 1 of 2")
  const flightLineAnchorRegex =
    /(?:^|\n)(?=(?:(?:[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2}\s+)?(?:Flight\s*(?![1-9]\b\s*(?:of\s+\d+\b|[·•.:|-]\s*(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|Outbound|Inbound|Return|Depart|Arriv)))#?\s*\d{1,4}\b|(?:[A-Z]{2}|[A-Z]\d|\d[A-Z])\s+#?\d{1,4}\b(?!\s*:\d{2}))))/g;

  const finalSegments: string[] = [];
  for (const seg of primarySegments) {
    const subChunks = splitByRegex(seg, new RegExp(flightLineAnchorRegex.source, 'g'), 20);
    if (subChunks.length > 1) {
      // Preserve a leading date-only or ordinal-date header line from the parent segment onto split chunks
      const firstLine = seg.split('\n')[0] || '';
      const hasDateHeader =
        /(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|\d{4}-\d{2}-\d{2})/i.test(
          firstLine
        ) && !/\b(?:[A-Z]{2}\s*\d{1,4}|Flight\s*#\s*\d{1,4})\b/i.test(firstLine);

      subChunks.forEach((chunk) => {
        if (hasDateHeader && !chunk.includes(firstLine)) {
          finalSegments.push(`${firstLine}\n${chunk}`);
        } else {
          finalSegments.push(chunk);
        }
      });
    } else {
      finalSegments.push(seg);
    }
  }

  return finalSegments.length > 0 ? finalSegments : [cleaned.trim()];
}