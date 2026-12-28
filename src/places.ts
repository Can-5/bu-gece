// The place list and the search used for places and for things in the sky.
import rows from "./data/places.json";
import zones from "./data/zones.json";
import type { Place } from "./sky.ts";

type Row = [string, string, number, number, number];
const list = rows as Row[];
const countries = new Intl.DisplayNames("tr", { type: "region" });

const toPlace = ([name, country, lat, lon, z]: Row): Place => ({ name, country, lat, lon, zone: zones[z]! });

/** Small letters without marks, so "igdir" finds "Iğdır". */
export const plain = (s: string) => s.toLocaleLowerCase("tr").normalize("NFD").replace(/\p{M}/gu, "").replaceAll("ı", "i");

const index = list.map((r) => plain(r[0]));

export const label = (p: Place) => (p.country === "TR" ? p.name : `${p.name}, ${countries.of(p.country)}`);

export function findPlaces(query: string): Place[] {
  const q = plain(query.trim());
  if (!q) return list.filter((r) => r[1] === "TR").slice(0, 8).map(toPlace);
  const starts: Row[] = [], inside: Row[] = [];
  index.forEach((name, i) => (name.startsWith(q) ? starts : name.includes(q) ? inside : null)?.push(list[i]!));
  return [...starts, ...inside].slice(0, 8).map(toPlace);
}

/** The largest place in the zone the device is set to. */
export function likelyPlace(): Place {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return toPlace(list.find((r) => zones[r[4]] === zone) ?? list.find((r) => r[0] === "Ankara")!);
}

export function nearest(lat: number, lon: number): Place {
  const rad = Math.PI / 180;
  const far = (r: Row) => -(Math.sin(lat * rad) * Math.sin(r[2] * rad) + Math.cos(lat * rad) * Math.cos(r[2] * rad) * Math.cos((lon - r[3]) * rad));
  return toPlace(list.reduce((a, b) => (far(b) < far(a) ? b : a)));
}
