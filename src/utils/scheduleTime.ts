export function cleanDisplayTime(timeStr?: string): string | null {
  if (!timeStr) return null;
  const str = timeStr.trim();
  if (!str || str.includes('undefined')) return null;

  const timePart = str.includes(' ') ? str.split(' ')[1] : str.includes('T') ? str.split('T')[1] : str;
  const match = timePart.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return timePart.length <= 8 ? timePart : null;

  const hours = parseInt(match[1], 10);
  const minutes = match[2];
  if (isNaN(hours)) return null;

  const period = hours >= 12 ? 'PM' : 'AM';
  const displayHours = hours % 12 || 12;
  return `${displayHours}:${minutes} ${period}`;
}

export function normalizeScheduleTime(raw?: string | null): string | null {
  if (!raw) return null;
  const str = raw.trim();
  if (!str || str.includes('undefined')) return null;

  const isoMatch = str.match(/(?:^|\s|T)(\d{1,2}):(\d{2})(?::\d{2})?(?:\s*([AP]M))?/i);
  if (!isoMatch) return null;

  let hours = parseInt(isoMatch[1], 10);
  const minutes = isoMatch[2];
  const meridiem = isoMatch[3]?.toUpperCase();

  if (Number.isNaN(hours)) return null;
  if (meridiem === 'PM' && hours < 12) hours += 12;
  if (meridiem === 'AM' && hours === 12) hours = 0;
  if (hours < 0 || hours > 23) return null;

  return `${String(hours).padStart(2, '0')}:${minutes}`;
}

export function formatScheduleTime(
  timeStr?: string | null,
  timeFormat: '12h' | '24h' = '12h'
): string | null {
  const normalized = normalizeScheduleTime(timeStr);
  if (!normalized) return null;
  if (timeFormat === '24h') return normalized;

  const [hStr, mStr] = normalized.split(':');
  const hours = parseInt(hStr, 10);
  const period = hours >= 12 ? 'PM' : 'AM';
  const displayHours = hours % 12 || 12;
  return `${displayHours}:${mStr} ${period}`;
}

export function computeArrivalDayOffset(
  depRaw?: string | null,
  arrRaw?: string | null,
  fallbackDepDate?: string | null
): number | null {
  if (!arrRaw) return null;
  const arrStr = arrRaw.trim();
  const depStr = (depRaw || '').trim();

  const explicitOffsetMatch = arrStr.match(/\+(\d)\b/);
  if (explicitOffsetMatch) {
    return parseInt(explicitOffsetMatch[1], 10);
  }

  const depDateMatch = depStr.match(/^(\d{4}-\d{2}-\d{2})/) || (fallbackDepDate || '').match(/^(\d{4}-\d{2}-\d{2})/);
  const arrDateMatch = arrStr.match(/^(\d{4}-\d{2}-\d{2})/);
  if (depDateMatch && arrDateMatch) {
    const depMs = Date.parse(`${depDateMatch[1]}T00:00:00Z`);
    const arrMs = Date.parse(`${arrDateMatch[1]}T00:00:00Z`);
    if (!Number.isNaN(depMs) && !Number.isNaN(arrMs)) {
      const diffDays = Math.round((arrMs - depMs) / (24 * 3600 * 1000));
      if (diffDays >= 0 && diffDays <= 5) {
        return diffDays;
      }
    }
  }

  return null;
}