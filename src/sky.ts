// Where things are in the sky, and when they can be seen. No drawing and no words here.
import {
  AstroTime, Body, Constellation, DefineStar, Equator, Horizon, Illumination, NextLocalSolarEclipse, NextLunarEclipse, Observer,
  Rotation_EQJ_HOR, SearchAltitude, SearchLocalSolarEclipse, SearchLunarEclipse, SearchRiseSet, SearchSunLongitude,
} from "astronomy-engine";
import { addDays, DAY, HOUR, instant, local, MINUTE } from "./time.ts";

export interface Place { name: string; country: string; lat: number; lon: number; zone: string }
export type Vec = [number, number, number];
export interface Spot { az: number; alt: number }

export const PLANETS = ["Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune"] as const;
export type Planet = (typeof PLANETS)[number];
export type Wanderer = Planet | "Sun" | "Moon";

const RAD = Math.PI / 180;
const STEP = 5 * MINUTE;
const observer = (p: Place) => new Observer(p.lat, p.lon, 0);
const at = (ms: number) => new AstroTime(new Date(ms));
const ms = (t: AstroTime | null) => (t ? t.date.getTime() : null);

/** Unit vector for right ascension and declination, both in degrees (J2000). */
export function unit(ra: number, dec: number): Vec {
  const c = Math.cos(dec * RAD);
  return [c * Math.cos(ra * RAD), c * Math.sin(ra * RAD), Math.sin(dec * RAD)];
}

/** Rows that turn a J2000 vector into east, north and up at a place and time. */
export function frame(time: number, place: Place): [Vec, Vec, Vec] {
  const { rot } = Rotation_EQJ_HOR(at(time), observer(place));
  // The library's axes are north, west and zenith; its first index is the source axis.
  const row = (k: number, sign: number): Vec => [sign * rot[0]![k]!, sign * rot[1]![k]!, sign * rot[2]![k]!];
  return [row(1, -1), row(0, 1), row(2, 1)];
}

export function turn(m: [Vec, Vec, Vec], v: Vec): Vec {
  const dot = (r: Vec) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2];
  return [dot(m[0]), dot(m[1]), dot(m[2])];
}

export function spot([e, n, u]: Vec): Spot {
  return { az: (Math.atan2(e, n) / RAD + 360) % 360, alt: Math.asin(Math.max(-1, Math.min(1, u))) / RAD };
}

/** How far the air lifts an object that is at this true altitude, in degrees (Saemundsson). */
export function lift(alt: number): number {
  return alt < -1 ? 0 : 1.02 / Math.tan((alt + 10.3 / (alt + 5.11)) * RAD) / 60;
}

/** J2000 direction of a Solar System body as seen from the place itself, which matters for the Moon. */
export function direction(body: Wanderer, time: number, place: Place): Vec {
  const { x, y, z } = Equator(body as Body, at(time), observer(place), false, true).vec;
  const r = Math.hypot(x, y, z);
  return [x / r, y / r, z / r];
}

/** Place in the sky as the eye sees it, with the lift of the air. */
export function seen(v: Vec, time: number, place: Place): Spot {
  const s = spot(turn(frame(time, place), v));
  return { az: s.az, alt: s.alt + lift(s.alt) };
}

export function light(body: Wanderer, time: number): { mag: number; lit: number; waxing: boolean; distance: number } {
  const i = Illumination(body as Body, at(time));
  const later = body === "Moon" ? Illumination(Body.Moon, at(time + HOUR)).phase_fraction : 0;
  return { mag: i.mag, lit: i.phase_fraction, waxing: later > i.phase_fraction, distance: i.geo_dist };
}

export function constellation(v: Vec): string {
  const { az: ra, alt: dec } = spot([v[1], v[0], v[2]]);
  return Constellation(ra / 15, dec).symbol;
}

// ---- One night -----------------------------------------------------------------------------------------------

export interface Night {
  date: string;
  /** Range shown: from shortly before sunset to shortly after sunrise, or a whole day where the Sun does neither. */
  from: number; to: number;
  sunset: number | null; sunrise: number | null;
  /** When the Sun is more than 12 degrees down: dark enough for stars. */
  dark: [number, number] | null;
}

/** The night that starts on this date and ends on the next. */
export function night(date: string, place: Place): Night {
  const noon = instant(date, 12, place.zone);
  const o = observer(place);
  const set = SearchRiseSet(Body.Sun, o, -1, at(noon), 1);
  const rise = SearchRiseSet(Body.Sun, o, 1, at(noon), 1);
  const down = SearchAltitude(Body.Sun, o, -1, at(noon), 1, -12);
  const up = down && SearchAltitude(Body.Sun, o, 1, down, 1, -12);
  const ordered = set && rise && set.ut < rise.ut;
  const from = ordered ? ms(set)! - 40 * MINUTE : noon;
  const to = ordered ? ms(rise)! + 40 * MINUTE : noon + DAY;
  let dark: Night["dark"] = down && up ? [ms(down)!, ms(up)!] : null;
  if (!dark && seen(direction("Sun", noon, place), noon, place).alt < -12) dark = [noon, noon + DAY];
  return { date, from, to, sunset: ms(set), sunrise: ms(rise), dark };
}

/** The date of the night that is going on now, or of the coming one by day. */
export function tonight(now: number, place: Place): string {
  const today = local(now, place.zone).date;
  const last = night(addDays(today, -1), place);
  return now < last.to ? last.date : today;
}

export interface Track {
  body: Wanderer;
  mag: number;
  /** When it can be seen: high enough, in a sky dark enough for its brightness. */
  visible: [number, number][];
  /** When it is above the horizon at all. */
  up: [number, number][];
  best: { time: number; az: number; alt: number } | null;
}

/** How low an object may stand, and how far the Sun must be down, to see something this bright. */
export function limits(mag: number): { alt: number; sun: number } {
  if (mag < -3) return { alt: 3, sun: -3 };
  if (mag < -1) return { alt: 5, sun: -6 };
  if (mag < 1) return { alt: 5, sun: -8 };
  if (mag < 2.5) return { alt: 7, sun: -10 };
  return { alt: 15, sun: -15 };
}

export function tracks(n: Night, place: Place): Track[] {
  const times: number[] = [];
  for (let t = n.from; t < n.to; t += STEP) times.push(t);
  times.push(n.to);
  const frames = times.map((t) => frame(t, place));
  const follow = (body: Wanderer) => times.map((t, i) => {
    const s = spot(turn(frames[i]!, direction(body, t, place)));
    return { az: s.az, alt: s.alt + lift(s.alt) };
  });
  const sun = follow("Sun");
  const runs = (ok: (i: number) => boolean) => {
    const found: [number, number][] = [];
    for (let i = 0; i < times.length; i++) {
      if (!ok(i)) continue;
      if (i && ok(i - 1)) found.at(-1)![1] = times[i]!;
      else found.push([times[i]!, times[i]!]);
    }
    return found.filter(([a, b]) => b > a);
  };
  /** Puts the true times of rising and setting in place of the nearest steps. */
  const snap = (list: [number, number][], { rise, set }: { rise: number | null; set: number | null }) =>
    list.map(([a, b]): [number, number] => [rise && Math.abs(a - rise) < 15 * MINUTE ? rise : a, set && Math.abs(b - set) < 15 * MINUTE ? set : b]);
  return (["Moon", ...PLANETS] as Wanderer[]).map((body) => {
    const path = follow(body);
    const { mag } = light(body, (n.from + n.to) / 2);
    const limit = body === "Moon" ? { alt: 0, sun: 90 } : limits(mag);
    const ok = (i: number) => path[i]!.alt > limit.alt && sun[i]!.alt < limit.sun;
    let top = -1;
    // Highest, but where possible after dusk and before dawn have left the sky.
    for (const sunLimit of [limit.sun - 5, limit.sun]) {
      if (top < 0) path.forEach((p, i) => { if (ok(i) && sun[i]!.alt < sunLimit && (top < 0 || p.alt > path[top]!.alt)) top = i; });
    }
    const up = snap(runs((i) => path[i]!.alt > 0), riseSet(body, place, n.from, n.to));
    return {
      body, mag, up, visible: body === "Moon" ? up : runs(ok),
      best: top < 0 ? null : { time: times[top]!, ...path[top]! },
    };
  });
}

/** Rising and setting between two instants. */
export function riseSet(target: Wanderer | Vec, place: Place, from: number, to: number): { rise: number | null; set: number | null } {
  let body: Body;
  if (typeof target === "string") body = target as Body;
  else {
    const { az: ra, alt: dec } = spot([target[1], target[0], target[2]]);
    DefineStar(Body.Star1, ra / 15, dec, 1000);
    body = Body.Star1;
  }
  const find = (dir: number) => ms(SearchRiseSet(body, observer(place), dir, at(from), (to - from) / DAY));
  return { rise: find(1), set: find(-1) };
}

// ---- The coming year -----------------------------------------------------------------------------------------

export type SkyEvent = { time: number; night: string; look: Vec } & (
  | { kind: "meteors"; shower: string; rate: (limit: number) => number; moon: number }
  | { kind: "sun"; total: boolean; covered: number; alt: number }
  | { kind: "moon"; total: boolean }
  | { kind: "pair"; a: Wanderer; b: Wanderer; apart: number }
);

/** Working list of the International Meteor Organization for 2027: longitude of the Sun (J2000), radiant, r, ZHR.
 *  The last number, how fast the rate falls per degree of the Sun, follows P. Jenniskens (1994). */
const SHOWERS: [string, number, number, number, number, number, number][] = [
  ["QUA", 283.15, 230, 49, 2.1, 80, 2.5], ["LYR", 32.32, 271, 34, 2.1, 18, 0.22], ["ETA", 45.5, 338, -1, 2.4, 50, 0.08],
  ["SDA", 128, 340, -16, 2.5, 25, 0.09], ["PER", 140, 48, 58, 2.2, 110, 0.35], ["ORI", 208, 95, 16, 2.5, 20, 0.12],
  ["LEO", 235.27, 152, 22, 2.5, 15, 0.39], ["GEM", 262.2, 112, 33, 2.6, 150, 0.81], ["URS", 270.7, 217, 76, 2.8, 10, 0.61],
];

/** Faintest star seen under moonlight; an estimate. */
const moonLimit = (alt: number, lit: number) => (alt < 0 ? 6.5 : 6.5 - 2.2 * lit * Math.min(1, 0.4 + alt / 60));

export function meteors(start: number, place: Place, days = 365): SkyEvent[] {
  return SHOWERS.flatMap(([shower, lon, ra, dec, r, zhr, fall]) => {
    const year = new Date(start).getUTCFullYear();
    // The list counts from the equinox of 2000, the library from that of the date.
    const peak = ms(SearchSunLongitude(lon + (50.29 / 3600) * (year - 2000), at(start - DAY), 367));
    if (peak === null || peak > start + days * DAY) return [];
    const look = unit(ra, dec);
    const strength = (t: number, limit: number) => {
      const up = seen(look, t, place).alt;
      if (up <= 0) return 0;
      const away = Math.abs(t - peak) / DAY * 0.986;
      const moon = moonLimit(seen(direction("Moon", t, place), t, place).alt, light("Moon", t).lit);
      return zhr * 10 ** (-fall * away) * Math.sin(up * RAD) / r ** (6.5 - Math.min(limit, moon));
    };
    let best = { time: 0, rate: 0, night: "" };
    const day = local(peak, place.zone).date;
    for (const date of [addDays(day, -2), addDays(day, -1), day, addDays(day, 1)]) {
      const n = night(date, place);
      if (!n.dark || n.to < start) continue;
      for (let t = n.dark[0]; t <= n.dark[1]; t += 30 * MINUTE) {
        const rate = strength(t, 6.5);
        if (rate > best.rate) best = { time: t, rate, night: date };
      }
    }
    if (best.rate < 3) return [];
    return [{ kind: "meteors", shower, time: best.time, night: best.night, look, moon: light("Moon", best.time).lit, rate: (limit: number) => strength(best.time, limit) }];
  });
}

export function eclipses(start: number, place: Place, days = 365): SkyEvent[] {
  const end = start + days * DAY;
  const found: SkyEvent[] = [];
  const dateOf = (t: number) => tonight(t, place);
  for (let e = SearchLocalSolarEclipse(at(start), observer(place)); ms(e.peak.time)! < end; e = NextLocalSolarEclipse(e.total_end?.time ?? e.partial_end.time, observer(place))) {
    const time = ms(e.peak.time)!;
    if (e.peak.altitude > 0) found.push({ kind: "sun", time, night: dateOf(time), look: direction("Sun", time, place), total: e.kind === "total", covered: e.obscuration, alt: e.peak.altitude });
  }
  for (let e = SearchLunarEclipse(at(start)); ms(e.peak)! < end; e = NextLunarEclipse(e.peak)) {
    if (e.kind === "penumbral") continue;
    const peak = ms(e.peak)!;
    // The moment nearest the middle at which the Moon is up here.
    const steps = Array.from({ length: Math.floor(e.sd_partial / 5) * 2 + 1 }, (_, i) => (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 5 * MINUTE);
    const time = steps.map((s) => peak + s).find((t) => seen(direction("Moon", t, place), t, place).alt > 2);
    if (time !== undefined) found.push({ kind: "moon", time, night: dateOf(time), look: direction("Moon", time, place), total: e.kind === "total" && Math.abs(time - peak) < e.sd_total * MINUTE });
  }
  return found;
}

const BRIGHT = ["Moon", "Venus", "Jupiter", "Mars", "Saturn", "Mercury"] as const;

/** Close meetings that can be seen from the place. Yields between days, so the page stays responsive. */
export function* meetings(start: number, place: Place, days = 365): Generator<undefined, SkyEvent[]> {
  const open = new Map<string, SkyEvent & { kind: "pair" }>();
  const found: SkyEvent[] = [];
  const first = tonight(start, place);
  for (let d = 0; d < days; d++) {
    const n = night(addDays(first, d), place);
    for (let t = n.from + 100 * MINUTE; t <= n.to - 90 * MINUTE; t += 2 * HOUR) {
      if (t < start) continue;
      const m = frame(t, place);
      const sun = spot(turn(m, direction("Sun", t, place))).alt;
      if (sun > -5) continue;
      const list = BRIGHT.map((body) => ({ body, v: direction(body, t, place) })).filter(({ v }) => spot(turn(m, v)).alt > 6);
      list.forEach((a, i) => list.slice(i + 1).forEach((b) => {
        const apart = Math.acos(Math.min(1, a.v[0] * b.v[0] + a.v[1] * b.v[1] + a.v[2] * b.v[2])) / RAD;
        if (apart > (a.body === "Moon" ? 4 : 3)) return;
        const key = a.body + b.body;
        const old = open.get(key);
        if (old && t - old.time < 12 * DAY) {
          if (apart < old.apart) Object.assign(old, { time: t, night: n.date, apart, look: b.v });
          return;
        }
        const event = { kind: "pair" as const, a: a.body, b: b.body, apart, time: t, night: n.date, look: b.v };
        open.set(key, event);
        found.push(event);
      }));
    }
    yield;
  }
  return found;
}

/** Altitude of the Sun, for the colour of the sky. */
export function sunAltitude(time: number, place: Place): number {
  const o = observer(place), t = at(time);
  const e = Equator(Body.Sun, t, o, true, true);
  return Horizon(t, o, e.ra, e.dec, "normal").altitude;
}
