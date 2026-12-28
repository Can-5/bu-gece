// Clock times in the zone of the chosen place, whatever zone the device is in.

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

const formats = new Map<string, Intl.DateTimeFormat>();

function format(zone: string): Intl.DateTimeFormat {
  let f = formats.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-CA", {
      timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
    });
    formats.set(zone, f);
  }
  return f;
}

export interface Local { date: string; hour: number; minute: number }

function fields(ms: number, zone: string): Record<string, string> {
  return Object.fromEntries(format(zone).formatToParts(ms).map((p) => [p.type, p.value]));
}

export function local(ms: number, zone: string): Local {
  const p = fields(ms, zone);
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour), minute: Number(p.minute) };
}

function offset(ms: number, zone: string): number {
  const p = fields(ms, zone);
  return Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}Z`) - Math.floor(ms / 1000) * 1000;
}

/** The instant at which clocks in the zone show this date and hour. */
export function instant(date: string, hour: number, zone: string): number {
  const utc = Date.parse(`${date}T00:00:00Z`) + hour * HOUR;
  const guess = utc - offset(utc, zone);
  return utc - offset(guess, zone);
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
}
