export interface CountryTimezoneOption {
  timeZone: string;
  label: string;
}

export const FEATURED_COUNTRY_TIMEZONES: CountryTimezoneOption[] = [
  { timeZone: 'Asia/Riyadh', label: 'Saudi Arabia (Riyadh)' },
  { timeZone: 'America/New_York', label: 'America — Eastern (New York)' },
  { timeZone: 'America/Chicago', label: 'America — Central (Chicago)' },
  { timeZone: 'America/Denver', label: 'America — Mountain (Denver)' },
  { timeZone: 'America/Los_Angeles', label: 'America — Pacific (Los Angeles)' },
  { timeZone: 'Europe/London', label: 'United Kingdom (London)' },
  { timeZone: 'Europe/Istanbul', label: 'Turkey (Istanbul)' },
  { timeZone: 'Europe/Rome', label: 'Italy (Rome)' },
  { timeZone: 'Europe/Moscow', label: 'Russia (Moscow)' },
  { timeZone: 'Asia/Yekaterinburg', label: 'Russia (Yekaterinburg)' },
  { timeZone: 'Asia/Novosibirsk', label: 'Russia (Novosibirsk)' },
  { timeZone: 'Asia/Vladivostok', label: 'Russia (Vladivostok)' },
  { timeZone: 'Asia/Kolkata', label: 'India (New Delhi / Mumbai)' },
  { timeZone: 'Asia/Karachi', label: 'Pakistan (Karachi / Islamabad)' },
  { timeZone: 'Asia/Dubai', label: 'UAE (Dubai)' },
  { timeZone: 'Asia/Dhaka', label: 'Bangladesh (Dhaka)' },
  { timeZone: 'Europe/Berlin', label: 'Germany (Berlin)' },
  { timeZone: 'Europe/Paris', label: 'France (Paris)' },
  { timeZone: 'Europe/Madrid', label: 'Spain (Madrid)' },
  { timeZone: 'America/Toronto', label: 'Canada (Toronto)' },
  { timeZone: 'America/Sao_Paulo', label: 'Brazil (Sao Paulo)' },
  { timeZone: 'Asia/Jakarta', label: 'Indonesia (Jakarta)' },
  { timeZone: 'Asia/Kuala_Lumpur', label: 'Malaysia (Kuala Lumpur)' },
  { timeZone: 'Asia/Singapore', label: 'Singapore' },
  { timeZone: 'Asia/Tokyo', label: 'Japan (Tokyo)' },
  { timeZone: 'Asia/Seoul', label: 'South Korea (Seoul)' },
  { timeZone: 'Africa/Cairo', label: 'Egypt (Cairo)' },
  { timeZone: 'Africa/Lagos', label: 'Nigeria (Lagos)' },
  { timeZone: 'Africa/Johannesburg', label: 'South Africa (Johannesburg)' },
  { timeZone: 'Australia/Sydney', label: 'Australia (Sydney)' },
];

const FEATURED_LABEL_MAP = new Map<string, string>(
  FEATURED_COUNTRY_TIMEZONES.map((item) => [item.timeZone, item.label])
);

FEATURED_LABEL_MAP.set('Asia/Calcutta', 'India (New Delhi / Mumbai)');
FEATURED_LABEL_MAP.set('US/Eastern', 'America — Eastern (New York)');
FEATURED_LABEL_MAP.set('US/Central', 'America — Central (Chicago)');
FEATURED_LABEL_MAP.set('US/Mountain', 'America — Mountain (Denver)');
FEATURED_LABEL_MAP.set('US/Pacific', 'America — Pacific (Los Angeles)');
FEATURED_LABEL_MAP.set('Europe/Kiev', 'Ukraine (Kyiv)');
FEATURED_LABEL_MAP.set('Europe/Kyiv', 'Ukraine (Kyiv)');

export function formatUtcOffsetFromMinutes(offsetMinutes: number): string {
  if (offsetMinutes === 0) return 'UTC+00:00';
  const sign = offsetMinutes > 0 ? '+' : '-';
  const abs = Math.abs(Math.round(offsetMinutes));
  const hh = String(Math.floor(abs / 60)).padStart(2, '0');
  const mm = String(abs % 60).padStart(2, '0');
  return `UTC${sign}${hh}:${mm}`;
}

export function parseFixedUtcOffsetMinutes(timeZone: string): number | null {
  const match = /^UTC([+-])(\d{1,2})(?::?(\d{2}))?$/i.exec(timeZone.trim());
  if (!match) return null;
  const sign = match[1] === '-' ? -1 : 1;
  const hh = Number(match[2]);
  const mm = Number(match[3] || '0');
  if (!Number.isFinite(hh) || !Number.isFinite(mm) || hh > 14 || mm >= 60) {
    return null;
  }
  return sign * (hh * 60 + mm);
}

export function isValidTimeZone(timeZone: string): boolean {
  if (!timeZone || typeof timeZone !== 'string') return false;
  if (parseFixedUtcOffsetMinutes(timeZone) !== null) return true;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export function detectVisitorTimezone(): string {
  try {
    const resolved = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (resolved && isValidTimeZone(resolved)) {
      return resolved;
    }
  } catch {
    // fallback to browser offset
  }
  const localOffsetMinutes = -new Date().getTimezoneOffset();
  return formatUtcOffsetFromMinutes(localOffsetMinutes);
}

export function getTimezoneOffsetMinutes(timeZone: string, date: Date = new Date()): number {
  const fixedOffset = parseFixedUtcOffsetMinutes(timeZone);
  if (fixedOffset !== null) {
    return fixedOffset;
  }

  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    const parts = formatter.formatToParts(date);
    const getNum = (type: string) => Number(parts.find((p) => p.type === type)?.value || '0');
    const targetUtcMs = Date.UTC(
      getNum('year'),
      getNum('month') - 1,
      getNum('day'),
      getNum('hour'),
      getNum('minute'),
      0
    );
    const baseUtcMs = Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate(),
      date.getUTCHours(),
      date.getUTCMinutes(),
      0
    );
    return Math.round((targetUtcMs - baseUtcMs) / 60000);
  } catch {
    return -date.getTimezoneOffset();
  }
}

export function getUtcOffsetLabel(timeZone: string, date: Date = new Date()): string {
  return formatUtcOffsetFromMinutes(getTimezoneOffsetMinutes(timeZone, date));
}

export function getTimezoneDisplayName(timeZone: string): string {
  const known = FEATURED_LABEL_MAP.get(timeZone);
  if (known) return known;
  if (parseFixedUtcOffsetMinutes(timeZone) !== null) return timeZone;
  return timeZone.replace(/_/g, ' ');
}

export function getAllWorldTimezoneOptions(): CountryTimezoneOption[] {
  const featuredSet = new Set(FEATURED_COUNTRY_TIMEZONES.map((item) => item.timeZone));
  const extra: CountryTimezoneOption[] = [];

  try {
    const supportedValuesOf = (
      Intl as unknown as { supportedValuesOf?: (key: string) => string[] }
    ).supportedValuesOf;
    if (typeof supportedValuesOf === 'function') {
      for (const tz of supportedValuesOf('timeZone')) {
        if (!featuredSet.has(tz)) {
          extra.push({ timeZone: tz, label: tz.replace(/_/g, ' ') });
        }
      }
    }
  } catch {
    // ignore if Intl.supportedValuesOf is unavailable
  }

  return [...FEATURED_COUNTRY_TIMEZONES, ...extra];
}

export function formatTimeInTimezone(date: Date = new Date(), timeZone?: string): string {
  if (!timeZone) {
    const hh = String(date.getHours()).padStart(2, '0');
    const mm = String(date.getMinutes()).padStart(2, '0');
    const ss = String(date.getSeconds()).padStart(2, '0');
    return `${hh}:${mm}:${ss}`;
  }

  const fixedOffset = parseFixedUtcOffsetMinutes(timeZone);
  if (fixedOffset !== null) {
    const shifted = new Date(date.getTime() + fixedOffset * 60000);
    const hh = String(shifted.getUTCHours()).padStart(2, '0');
    const mm = String(shifted.getUTCMinutes()).padStart(2, '0');
    const ss = String(shifted.getUTCSeconds()).padStart(2, '0');
    return `${hh}:${mm}:${ss}`;
  }

  try {
    const formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    const parts = formatter.formatToParts(date);
    const hh = (parts.find((p) => p.type === 'hour')?.value ?? '00').padStart(2, '0');
    const mm = (parts.find((p) => p.type === 'minute')?.value ?? '00').padStart(2, '0');
    const ss = (parts.find((p) => p.type === 'second')?.value ?? '00').padStart(2, '0');
    return `${hh === '24' ? '00' : hh}:${mm}:${ss}`;
  } catch {
    const hh = String(date.getHours()).padStart(2, '0');
    const mm = String(date.getMinutes()).padStart(2, '0');
    const ss = String(date.getSeconds()).padStart(2, '0');
    return `${hh}:${mm}:${ss}`;
  }
}
