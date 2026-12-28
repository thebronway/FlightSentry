import { escapeHtml } from './shared';

export type AlertTone = 'positive' | 'negative' | 'info' | 'warning';

export interface AlertRow {
  label: string;
  value: string;
}

export interface AlertSection {
  title?: string;
  subtitle?: string;
  rows: AlertRow[];
  link?: { label: string; url: string };
}

export interface AlertListItem {
  name: string;
  detail?: string;
  value?: string;
  highlight?: boolean;
}

/** One alert, described once and rendered as HTML for email and Markdown for the other channels. */
export interface AlertContent {
  subject: string;
  tone: AlertTone;
  label: string; // Kind of alert, shown above the heading in emails
  heading: string;
  subheading?: string; // Travel dates, shown large under the heading
  intro?: string;
  hero?: { label: string; value: string; detail?: string; rows: AlertRow[] };
  sections: AlertSection[];
  list?: { title: string; items: AlertListItem[] };
  note?: string;
  actions: { label: string; url: string; primary?: boolean }[];
  footer?: string;
}

export interface AlertPayload {
  title: string;
  body: string;
  htmlBody: string;
  tone: AlertTone;
}

// Light-background shades of the DESIGN_GUIDE.md semantic colors: emerald, rose, sky and amber
const TONE_COLORS: Record<AlertTone, string> = {
  positive: '#047857',
  negative: '#be123c',
  info: '#0369a1',
  warning: '#b45309',
};

const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

/** Splits a link typed inside a value, so text from an email cannot become a clickable link. */
const plainValue = (value: string) => value.replace(/\]\(/g, '] (').replace(/\s*[\r\n]+\s*/g, ' ');

export function renderAlertMarkdown(content: AlertContent): string {
  const blocks: string[] = [
    [content.heading, content.subheading]
      .filter((line): line is string => Boolean(line))
      .map((line) => `**${plainValue(line)}**`)
      .join('\n'),
  ];
  const rowLines = (rows: AlertRow[]) => rows.map((r) => `**${r.label}:** ${plainValue(r.value)}`);

  if (content.intro) blocks.push(content.intro);
  if (content.hero) {
    const { label, value, detail, rows } = content.hero;
    blocks.push([`**${label}:** ${value}${detail ? ` (${detail})` : ''}`, ...rowLines(rows)].join('\n'));
  }
  for (const section of content.sections) {
    const lines = rowLines(section.rows);
    if (section.subtitle) lines.unshift(`**${plainValue(section.subtitle)}**`);
    if (section.title) lines.unshift(`**${plainValue(section.title)}**`);
    if (section.link) lines.push(`[${section.link.label}](${section.link.url})`);
    blocks.push(lines.join('\n'));
  }
  if (content.list && content.list.items.length > 0) {
    const items = content.list.items.map(
      (item) => `• ${plainValue([item.name, item.detail, item.value].filter(Boolean).join(' · '))}`
    );
    blocks.push([`**${content.list.title}**`, ...items].join('\n'));
  }
  if (content.note) blocks.push(content.note);
  if (content.actions.length > 0) {
    blocks.push(content.actions.map((a) => `[${a.label}](${a.url})`).join(' · '));
  }
  if (content.footer) blocks.push(content.footer);
  return blocks.join('\n\n');
}

function renderRowsHtml(rows: AlertRow[]): string {
  if (rows.length === 0) return '';
  const cells = rows.map(
    (r) =>
      `<tr><td width="130" valign="top" style="padding:5px 12px 5px 0;font-size:13px;line-height:20px;color:#64748b;">${escapeHtml(r.label)}</td>` +
      `<td valign="top" style="padding:5px 0;font-size:14px;line-height:20px;color:#0f172a;word-break:break-word;">${escapeHtml(r.value)}</td></tr>`
  );
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${cells.join('')}</table>`;
}

function renderHeroHtml(hero: NonNullable<AlertContent['hero']>, color: string): string {
  return (
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;"><tr><td style="padding:16px 18px;">` +
    `<div style="font-size:13px;line-height:18px;color:#64748b;">${escapeHtml(hero.label)}</div>` +
    `<div style="font-size:32px;line-height:40px;font-weight:700;color:${color};">${escapeHtml(hero.value)}</div>` +
    (hero.detail ? `<div style="font-size:13px;line-height:18px;color:#64748b;">${escapeHtml(hero.detail)}</div>` : '') +
    (hero.rows.length > 0 ? `<div style="margin-top:10px;padding-top:7px;border-top:1px solid #e2e8f0;">${renderRowsHtml(hero.rows)}</div>` : '') +
    `</td></tr></table>`
  );
}

function renderSectionHtml(section: AlertSection, boxed: boolean): string {
  const inner =
    (section.title
      ? `<div style="font-size:15px;line-height:22px;font-weight:600;color:#0f172a;">${escapeHtml(section.title)}</div>`
      : '') +
    (section.subtitle
      ? `<div style="margin-bottom:4px;font-size:15px;line-height:22px;font-weight:600;color:#334155;">${escapeHtml(section.subtitle)}</div>`
      : '') +
    renderRowsHtml(section.rows) +
    (section.link
      ? `<div style="margin-top:8px;"><a href="${escapeHtml(section.link.url)}" style="font-size:14px;font-weight:600;color:#0369a1;">${escapeHtml(section.link.label)}</a></div>`
      : '');
  if (!boxed) return inner;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid #e2e8f0;border-radius:8px;"><tr><td style="padding:14px 16px;">${inner}</td></tr></table>`;
}

function renderListHtml(list: NonNullable<AlertContent['list']>, color: string): string {
  const rows = list.items.map((item) => {
    const weight = item.highlight ? 700 : 400;
    return (
      `<tr><td valign="top" style="padding:9px 12px 9px 0;border-top:1px solid #e2e8f0;font-size:14px;line-height:20px;font-weight:${weight};color:#0f172a;">${escapeHtml(item.name)}` +
      (item.detail ? `<div style="font-size:12px;line-height:18px;font-weight:400;color:#64748b;">${escapeHtml(item.detail)}</div>` : '') +
      `</td><td valign="top" align="right" style="padding:9px 0;border-top:1px solid #e2e8f0;font-size:14px;line-height:20px;font-weight:600;white-space:nowrap;color:${item.highlight ? color : '#0f172a'};">${escapeHtml(item.value || '')}</td></tr>`
    );
  });
  return (
    `<div style="font-size:14px;line-height:20px;font-weight:600;color:#0f172a;margin-bottom:8px;">${escapeHtml(list.title)}</div>` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows.join('')}</table>`
  );
}

function renderActionsHtml(actions: AlertContent['actions']): string {
  return actions
    .map((a) => {
      const colors = a.primary
        ? 'background-color:#0f172a;border:1px solid #0f172a;color:#ffffff;'
        : 'background-color:#ffffff;border:1px solid #cbd5e1;color:#0f172a;';
      return `<a href="${escapeHtml(a.url)}" style="display:inline-block;margin:0 8px 8px 0;padding:10px 16px;border-radius:6px;font-size:14px;line-height:20px;font-weight:600;text-decoration:none;${colors}">${escapeHtml(a.label)}</a>`;
    })
    .join('');
}

export function renderAlertHtml(content: AlertContent): string {
  const color = TONE_COLORS[content.tone];
  const boxed = content.sections.length > 1;
  const blocks: string[] = [];

  if (content.hero) blocks.push(renderHeroHtml(content.hero, color));
  for (const section of content.sections) blocks.push(renderSectionHtml(section, boxed));
  if (content.list && content.list.items.length > 0) blocks.push(renderListHtml(content.list, color));
  if (content.note) {
    blocks.push(`<div style="font-size:14px;line-height:21px;color:#475569;">${escapeHtml(content.note)}</div>`);
  }
  if (content.actions.length > 0) blocks.push(renderActionsHtml(content.actions));

  return (
    `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(content.subject)}</title></head>` +
    `<body style="margin:0;padding:0;background-color:#f1f5f9;">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f1f5f9;"><tr><td align="center" style="padding:24px 12px;">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:10px;font-family:${FONT};text-align:left;">` +
    `<tr><td style="padding:24px 24px 0;">` +
    `<div style="font-size:13px;line-height:18px;font-weight:600;color:${color};">${escapeHtml(content.label)}</div>` +
    `<h1 style="margin:4px 0 0;font-size:22px;line-height:30px;font-weight:700;color:#0f172a;">${escapeHtml(content.heading)}</h1>` +
    (content.subheading ? `<div style="margin-top:2px;font-size:18px;line-height:26px;font-weight:600;color:#334155;">${escapeHtml(content.subheading)}</div>` : '') +
    (content.intro ? `<div style="margin-top:6px;font-size:14px;line-height:21px;color:#475569;">${escapeHtml(content.intro)}</div>` : '') +
    `</td></tr>` +
    blocks.map((b) => `<tr><td style="padding:18px 24px 0;">${b}</td></tr>`).join('') +
    `<tr><td style="padding:22px 24px 20px;"><div style="border-top:1px solid #e2e8f0;padding-top:14px;font-size:12px;line-height:18px;color:#64748b;">Sent by FlightSentry${content.footer ? `. ${escapeHtml(content.footer)}` : ''}</div></td></tr>` +
    `</table></td></tr></table></body></html>`
  );
}

export function renderAlert(content: AlertContent): AlertPayload {
  return {
    title: content.subject,
    body: renderAlertMarkdown(content),
    htmlBody: renderAlertHtml(content),
    tone: content.tone,
  };
}
