// Builds src/data from the d3-celestial package and the GeoNames city list.
// Usage: node tools/data.mjs <d3-celestial/data> <cities15000.txt>
import { readFileSync, writeFileSync } from "node:fs";
const [cel, cities] = process.argv.slice(2);
const read = (f) => JSON.parse(readFileSync(`${cel}/${f}.json`, "utf8")).features ?? JSON.parse(readFileSync(`${cel}/${f}.json`, "utf8"));
const out = (f, rows) => {
  const text = JSON.stringify(rows).replaceAll("],[", "],\n[");
  writeFileSync(new URL(`../src/data/${f}.json`, import.meta.url), text);
  console.log(f, rows.length, `${text.length >> 10} KB`);
};
const r = (n, d = 2) => Number(Number(n).toFixed(d));

// Stars: right ascension and declination in degrees (J2000), magnitude, colour index, name.
const names = read("starnames");
out("stars", read("stars.6").map((s) => {
  const row = [...s.geometry.coordinates.map((c) => r(c, 3)), r(s.properties.mag), r(s.properties.bv || 0)];
  const name = names[s.id]?.name;
  return name && s.properties.mag < 3.6 ? [...row, name] : row;
}).sort((a, b) => a[2] - b[2]));

// Constellations: abbreviation, label position, lines.
const lines = new Map(read("constellations.lines").map((c) => [c.id, c.geometry.coordinates]));
out("constellations", read("constellations").map((c) =>
  [c.id, Number(c.properties.rank), ...c.geometry.coordinates, (lines.get(c.id) ?? []).map((l) => l.map((p) => p.map((n) => r(n))))]));

// Milky Way: an even grid of points with the number of brightness outlines around each.
const inside = (x, y, ring) => {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
};
const levels = read("mw").map((f) => f.geometry.coordinates);
const milky = [];
for (let dec = -88; dec <= 88; dec += 2.5) {
  const step = 2.5 / Math.cos((dec * Math.PI) / 180);
  for (let ra = -180; ra < 180; ra += step) {
    const n = levels.filter((polys) => polys.filter((p) => p.filter((ring) => inside(ra, dec, ring)).length % 2).length % 2).length;
    if (n) milky.push([r(ra, 1), r(dec, 1), n]);
  }
}
out("milkyway", milky);

// Places: every listed one in Turkey, elsewhere those above 100 000 people and the capitals. Largest first.
const zones = [];
const zone = (z) => (zones.includes(z) ? zones.indexOf(z) : zones.push(z) - 1);
const places = readFileSync(cities, "utf8").trim().split("\n").map((l) => l.split("\t"))
  .filter((c) => c[7] !== "PPLX" && (c[8] === "TR" || Number(c[14]) >= 100000 || c[7] === "PPLC"))
  .sort((a, b) => b[14] - a[14])
  .map((c) => [c[1] === "Istanbul" ? "İstanbul" : c[1], c[8], r(c[4]), r(c[5]), zone(c[17])]);
out("places", places);
out("zones", zones);
