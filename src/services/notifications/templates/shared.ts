import { RouteItinerary } from '@/types';
import { formatCurrency } from '@/utils/format';
import { getAirlineName } from '@/utils/airline';
import { filterOutIgnoredItineraries } from '@/utils/ignoredItineraries';
import { cleanDisplayTime } from '@/utils/scheduleTime';

export interface CompetitorSummary {
  code: string;
  name: string;
  price: number;
  flightNumber?: string;
  departureTime?: string;
  isNonstop?: boolean;
  stops?: number;
}

export function resolveBaseUrl(appBaseUrl?: string | null): string {
  const cleaned = (appBaseUrl || '').trim().replace(/\/+$/, '');
  return cleaned || 'http://localhost:4000';
}

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function extractCompetitorSummaries(
  itinerariesInput?: RouteItinerary[],
  metadata?: string | null,
  ignoredItineraries?: string | null
): CompetitorSummary[] {
  let itineraries: RouteItinerary[] = itinerariesInput || [];
  if (itineraries.length === 0 && metadata) {
    try {
      const parsed = JSON.parse(metadata);
      if (Array.isArray(parsed)) itineraries = parsed;
    } catch {
      // Ignored
    }
  }

  itineraries = filterOutIgnoredItineraries(itineraries, ignoredItineraries);

  const competitorMap: Record<string, CompetitorSummary> = {};
  itineraries.forEach((it) => {
    const code = (it.airline || '').toUpperCase();
    if (!code || typeof it.price !== 'number' || it.price <= 0) return;
    if (!competitorMap[code] || it.price < competitorMap[code].price) {
      competitorMap[code] = {
        code,
        name: getAirlineName(code),
        price: it.price,
        flightNumber: it.flightNumber,
        departureTime: it.departureTime,
        isNonstop: it.isNonstop,
        stops: it.stops,
      };
    }
  });

  return Object.values(competitorMap).sort((a, b) => a.price - b.price);
}

export function renderCompetitorsMarkdown(
  competitors: CompetitorSummary[],
  currency: string,
  heading: string,
  highlight?: { airlineCode: string; price: number }
): string {
  if (competitors.length === 0) return '';

  let md = `**${heading}:**\n`;
  competitors.forEach((comp) => {
    const isWinner =
      Boolean(highlight) &&
      comp.code === highlight!.airlineCode &&
      comp.price === highlight!.price;
    const formattedTime = cleanDisplayTime(comp.departureTime);
    const parts: string[] = [];
    if (comp.flightNumber) parts.push(`#${comp.flightNumber}`);
    if (comp.isNonstop !== undefined) {
      parts.push(comp.isNonstop ? 'Nonstop' : `${comp.stops || 1} Stop`);
    }
    if (formattedTime) parts.push(formattedTime);
    const detailStr = parts.length > 0 ? ` (${parts.join(' · ')})` : '';
    md += `• ${isWinner ? '🏆 ' : ''}**${comp.name} (${comp.code})**: ${formatCurrency(comp.price, currency)}${detailStr}\n`;
  });
  md += `\n`;
  return md;
}

export function renderCompetitorsHtml(
  competitors: CompetitorSummary[],
  currency: string,
  heading: string,
  highlight?: { airlineCode: string; price: number }
): string {
  if (competitors.length === 0) return '';

  let html = `<h3 style="font-size: 14px; text-transform: uppercase; letter-spacing: 0.05em; color: #475569; margin-bottom: 8px;">${escapeHtml(heading)}</h3>`;
  html += `<table style="width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 20px;">`;
  html += `<tr style="background-color: #f8fafc; border-bottom: 1px solid #e2e8f0; text-align: left; font-size: 11px; text-transform: uppercase; color: #64748b;"><th style="padding: 8px;">Airline</th><th style="padding: 8px;">Flight</th><th style="padding: 8px; text-align: right;">Price</th></tr>`;

  competitors.forEach((comp) => {
    const isWinner =
      Boolean(highlight) &&
      comp.code === highlight!.airlineCode &&
      comp.price === highlight!.price;
    const formattedTime = cleanDisplayTime(comp.departureTime);
    const flightMeta = `${comp.flightNumber ? `#${comp.flightNumber}` : ''} ${formattedTime || ''}`.trim();

    html += `<tr style="border-bottom: 1px solid #f1f5f9; ${isWinner ? 'background-color: #f0fdf4; font-weight: bold;' : ''}">`;
    html += `<td style="padding: 8px;">${escapeHtml(comp.name)} (${escapeHtml(comp.code)})</td>`;
    html += `<td style="padding: 8px; color: #64748b;">${escapeHtml(flightMeta)}</td>`;
    html += `<td style="padding: 8px; text-align: right; ${isWinner ? 'color: #16a34a;' : ''}">${escapeHtml(formatCurrency(comp.price, currency))}</td>`;
    html += `</tr>`;
  });

  html += `</table>`;
  return html;
}