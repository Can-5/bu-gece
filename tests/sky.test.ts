import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { direction, eclipses, frame, light, meetings, meteors, night, riseSet, spot, tonight, tracks, turn, type Place, type Wanderer } from "../src/sky.ts";
import { instant, local, MINUTE } from "../src/time.ts";

const istanbul: Place = { name: "İstanbul", country: "TR", lat: 41.01, lon: 28.95, zone: "Europe/Istanbul" };
const cape: Place = { name: "Cape Town", country: "ZA", lat: -33.92, lon: 18.42, zone: "Africa/Johannesburg" };
const tromso: Place = { name: "Tromsø", country: "NO", lat: 69.65, lon: 18.96, zone: "Europe/Oslo" };
const clock = (t: number | null, p: Place) => {
  assert.ok(t !== null);
  const l = local(t, p.zone);
  return l.hour * 60 + l.minute;
};
const near = (got: number | null, want: string, p: Place) => {
  const [h, m] = want.split(":").map(Number) as [number, number];
  assert.ok(Math.abs(clock(got, p) - (h * 60 + m)) <= 1, `${clock(got, p) / 60} instead of ${want}`);
};

test("positions agree with JPL Horizons", () => {
  const ids: Record<string, Wanderer> = { 10: "Sun", 301: "Moon", 199: "Mercury", 299: "Venus", 499: "Mars", 599: "Jupiter", 699: "Saturn", 799: "Uranus", 899: "Neptune" };
  const rows = readFileSync(new URL("jpl.txt", import.meta.url), "utf8").trim().split("\n");
  assert.equal(rows.length, 36);
  let worst = 0;
  for (const row of rows) {
    const [site, id, data] = row.split("|") as [string, string, string];
    const [lon, lat] = site.split(",").map(Number) as [number, number];
    const c = data.split(",").map((x) => x.trim());
    const time = Date.parse(c[0]!.replace(/(\d+)-(\w+)-(\d+) (.*)/, "$2 $3 $1 $4 UTC"));
    const [az, alt, mag, , lit] = c.slice(3).map(Number) as [number, number, number, number, number];
    const place = { ...istanbul, lat, lon };
    const got = spot(turn(frame(time, place), direction(ids[id]!, time, place)));
    const dAz = (((got.az - az + 540) % 360) - 180) * Math.cos((alt * Math.PI) / 180);
    const off = Math.hypot(dAz, got.alt - alt);
    worst = Math.max(worst, off);
    assert.ok(off < 0.02, `${ids[id]} is ${off} degrees off`);
    const l = light(ids[id]!, time);
    // The new Moon in front of the Sun has no useful magnitude.
    if (lit > 1) assert.ok(Math.abs(l.mag - mag) < 0.35, `${ids[id]} magnitude ${l.mag} instead of ${mag}`);
    if (id !== "10") assert.ok(Math.abs(l.lit * 100 - lit) < 1, `${ids[id]} lit ${l.lit}`);
  }
  console.log(`largest difference: ${(worst * 60).toFixed(2)} arc minutes`);
});

test("rising and setting agree with the US Naval Observatory", () => {
  const a = night("2026-12-28", istanbul);
  near(a.sunset, "17:43", istanbul);
  near(night("2026-12-27", istanbul).sunrise, "08:28", istanbul);
  near(riseSet("Moon", istanbul, a.from, a.to).rise, "23:12", istanbul);
  const b = night("2027-06-21", cape);
  near(b.sunset, "17:45", cape);
  near(riseSet("Moon", cape, b.from, b.to).rise, "19:57", cape);
  const c = night("2027-01-10", istanbul);
  near(riseSet("Moon", istanbul, c.from, c.to).set, "20:28", istanbul);
});

test("places without sunset or sunrise get a whole day", () => {
  const summer = night("2027-06-21", tromso);
  assert.equal(summer.sunset, null);
  assert.equal(summer.dark, null);
  assert.equal(summer.to - summer.from, 24 * 60 * MINUTE);
  assert.ok(tracks(summer, tromso).every((t) => t.body === "Moon" || t.visible.length === 0));
  const winter = night("2026-12-21", tromso);
  assert.equal(winter.sunset, null);
  assert.ok(winter.dark);
});

test("the night belongs to the evening it began on", () => {
  const z = istanbul.zone;
  assert.equal(tonight(instant("2026-12-29", 3, z), istanbul), "2026-12-28");
  assert.equal(tonight(instant("2026-12-29", 11, z), istanbul), "2026-12-29");
  assert.equal(tonight(instant("2026-12-29", 21, z), istanbul), "2026-12-29");
});

test("clock changes keep noon at noon", () => {
  assert.equal(new Date(instant("2027-03-28", 12, "Europe/Oslo")).toISOString(), "2027-03-28T10:00:00.000Z");
  assert.equal(new Date(instant("2027-03-27", 12, "Europe/Oslo")).toISOString(), "2027-03-27T11:00:00.000Z");
});

test("the coming year has the known events", () => {
  const start = Date.parse("2026-12-28T10:00:00Z");
  const showers = meteors(start, istanbul);
  const quadrantids = showers.find((e) => e.kind === "meteors" && e.shower === "QUA");
  assert.equal(quadrantids?.night, "2027-01-03");
  assert.equal(showers.find((e) => e.kind === "meteors" && e.shower === "PER")?.night, "2027-08-12");
  for (const s of showers) if (s.kind === "meteors") assert.ok(s.rate(4.5) < s.rate(6.5) || s.moon > 0.5);
  const sun = eclipses(start, istanbul).find((e) => e.kind === "sun");
  assert.ok(sun?.kind === "sun" && !sun.total && sun.covered > 0.2 && sun.covered < 0.6);
  assert.equal(local(sun.time, istanbul.zone).date, "2027-08-02");
  const luxor = eclipses(start, { ...istanbul, lat: 25.69, lon: 32.64, zone: "Africa/Cairo" }).find((e) => e.kind === "sun");
  assert.ok(luxor?.kind === "sun" && luxor.total);
});

test("meetings are close, visible and listed once", () => {
  const run = meetings(Date.parse("2026-12-28T10:00:00Z"), istanbul);
  let step = run.next();
  while (!step.done) step = run.next();
  const list = step.value;
  assert.ok(list.length > 2 && list.length < 40, String(list.length));
  for (const e of list) {
    assert.ok(e.kind === "pair" && e.apart <= 4);
    assert.ok(spot(turn(frame(e.time, istanbul), direction(e.a, e.time, istanbul))).alt > 5);
    console.log(local(e.time, istanbul.zone).date, e.a, e.b, e.apart.toFixed(2));
  }
});
