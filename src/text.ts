// Every word on the screen that depends on numbers or on the sky.
import type { Night, SkyEvent, Spot, Track, Wanderer } from "./sky.ts";
import { local } from "./time.ts";

export const BODIES: Record<Wanderer, string> = {
  Sun: "Güneş", Moon: "Ay", Mercury: "Merkür", Venus: "Venüs", Mars: "Mars", Jupiter: "Jüpiter", Saturn: "Satürn", Uranus: "Uranüs", Neptune: "Neptün",
};

export const CONSTELLATIONS: Record<string, string> = {
  And: "Andromeda", Ant: "Pompa", Aps: "Cennetkuşu", Aqr: "Kova", Aql: "Kartal", Ara: "Sunak", Ari: "Koç", Aur: "Arabacı", Boo: "Çoban", Cae: "Çelikkalem",
  Cam: "Zürafa", Cnc: "Yengeç", CVn: "Av Köpekleri", CMa: "Büyük Köpek", CMi: "Küçük Köpek", Cap: "Oğlak", Car: "Karina", Cas: "Kraliçe", Cen: "Erboğa", Cep: "Kral",
  Cet: "Balina", Cha: "Bukalemun", Cir: "Pergel", Col: "Güvercin", Com: "Berenis’in Saçı", CrA: "Güney Tacı", CrB: "Kuzey Tacı", Crv: "Karga", Crt: "Kupa", Cru: "Güneyhaçı",
  Cyg: "Kuğu", Del: "Yunus", Dor: "Kılıçbalığı", Dra: "Ejderha", Equ: "Tay", Eri: "Irmak", For: "Ocak", Gem: "İkizler", Gru: "Turna", Her: "Herkül", Hor: "Saat",
  Hya: "Suyılanı", Hyi: "Küçük Suyılanı", Ind: "Hintli", Lac: "Kertenkele", Leo: "Aslan", LMi: "Küçük Aslan", Lep: "Tavşan", Lib: "Terazi", Lup: "Kurt", Lyn: "Vaşak",
  Lyr: "Çalgı", Men: "Masa", Mic: "Mikroskop", Mon: "Tekboynuz", Mus: "Sinek", Nor: "Gönye", Oct: "Sekizlik", Oph: "Yılancı", Ori: "Avcı (Orion)", Pav: "Tavus",
  Peg: "Kanatlı At", Per: "Kahraman", Phe: "Anka", Pic: "Ressam", PsA: "Güney Balığı", Psc: "Balıklar", Pup: "Pupa", Pyx: "Pusula", Ret: "Ağcık", Scl: "Heykeltıraş",
  Sco: "Akrep", Sct: "Kalkan", Ser: "Yılan", Sex: "Altılık", Sge: "Okçuk", Sgr: "Yay", Tau: "Boğa", Tel: "Teleskop", TrA: "Güney Üçgeni", Tri: "Üçgen", Tuc: "Tukan",
  UMa: "Büyük Ayı", UMi: "Küçük Ayı", Vel: "Yelken", Vir: "Başak", Vol: "Uçanbalık", Vul: "Tilkicik",
};

export const STAR_NAMES: Record<string, string> = { Sirius: "Akyıldız (Sirius)", Polaris: "Kutup Yıldızı", Shedar: "Şedar", Kochab: "Koçab" };

export const SHOWERS: Record<string, [name: string, from: string]> = {
  QUA: ["Quadrantid", "Çoban"], LYR: ["Lirid", "Çalgı"], ETA: ["Eta Aquarid", "Kova"], SDA: ["Delta Aquarid", "Kova"], PER: ["Perseid", "Kahraman"],
  ORI: ["Orionid", "Avcı"], LEO: ["Leonid", "Aslan"], GEM: ["Geminid", "İkizler"], URS: ["Ursid", "Küçük Ayı"],
};

// ---- Turkish endings for clock times --------------------------------------------------------------------------

const ONES = ["da", "de", "de", "te", "te", "te", "da", "de", "de", "da"];
const TENS = ["da", "da", "de", "da", "ta", "de"];
const TO_ONES = ["a", "e", "ye", "e", "e", "e", "ya", "ye", "e", "a"];
const TO_TENS = ["a", "a", "ye", "a", "a", "ye"];

const pad = (n: number) => String(n).padStart(2, "0");
/** The number said last: 21.00 is read "yirmi bir", 21.40 "yirmi bir kırk". */
const ending = (h: number, m: number, ones: string[], tens: string[]) => {
  const n = m || h;
  return (n % 10 || n === 0 ? ones[n % 10] : tens[n / 10]) ?? "";
};

export function clock(ms: number, zone: string): string {
  const { hour, minute } = local(ms, zone);
  return `${pad(hour)}.${pad(minute)}`;
}
export function atClock(ms: number, zone: string): string {
  const { hour, minute } = local(ms, zone);
  return `${clock(ms, zone)}’${ending(hour, minute, ONES, TENS)}`;
}
export function fromClock(ms: number, zone: string): string {
  return `${atClock(ms, zone)}n`;
}
export function toClock(ms: number, zone: string): string {
  const { hour, minute } = local(ms, zone);
  return `${clock(ms, zone)}’${ending(hour, minute, TO_ONES, TO_TENS)}`;
}

export function day(date: string, style: "long" | "short" = "long"): string {
  return new Intl.DateTimeFormat("tr", { timeZone: "UTC", day: "numeric", month: "long", weekday: style === "long" ? "long" : undefined }).format(Date.parse(`${date}T00:00:00Z`));
}

/** "yüzde 38’i": the ending after a whole number up to 100. */
export function ofIt(n: number): string {
  if (n === 100) return "ü";
  const ones = ["ı", "i", "si", "ü", "ü", "i", "sı", "si", "i", "u"], tens = ["ı", "u", "si", "u", "ı", "si", "ı", "i", "i", "ı"];
  return (n % 10 ? ones[n % 10] : tens[n / 10])!;
}

const number = (n: number, digits = 0) => new Intl.NumberFormat("tr", { maximumFractionDigits: digits }).format(n);

// ---- Directions ------------------------------------------------------------------------------------------------

export const COMPASS = ["kuzey", "kuzeydoğu", "doğu", "güneydoğu", "güney", "güneybatı", "batı", "kuzeybatı"];
const where = (az: number) => COMPASS[Math.round(az / 45) % 8]!;
const inThe = (az: number) => { const w = where(az); return w + (/[ıou]$|a$/.test(w) || w.endsWith("doğu") ? "da" : "de"); };

/** Height in fists at arm's length, each about ten degrees. */
export function height(alt: number): string {
  if (alt > 75) return "neredeyse tam tepende";
  if (alt < 8) return "ufkun hemen üstünde";
  return `ufuktan ${["", "bir", "iki", "üç", "dört", "beş", "altı", "yedi", "sekiz"][Math.round(alt / 10)]} yumruk yukarıda`;
}
export const place = (s: Spot) => (s.alt > 75 ? height(s.alt) : `${inThe(s.az)}, ${height(s.alt)}`);

export const capital = (s: string) => s.charAt(0).toLocaleUpperCase("tr") + s.slice(1);

// ---- Sentences ---------------------------------------------------------------------------------------------------

export const needsGlass = (mag: number) => mag > 5.3;

export function brightness(mag: number): string {
  if (mag < -2) return "çok parlak, ilk bakışta görünür";
  if (mag < 0.5) return "parlak, şehirden de görünür";
  if (mag < 2.6) return "çıplak gözle kolay görünür";
  if (mag < 4.2) return "çıplak gözle görünür, şehirde zor";
  if (mag < 5.6) return "çok sönük, karanlık bir yer ister";
  return "çıplak gözle görünmez, dürbün ister";
}

export function moonShape(lit: number, waxing: boolean): string {
  if (lit < 0.02) return "yeni ay";
  if (lit > 0.98) return "dolunay";
  if (lit < 0.4) return waxing ? "büyüyen hilal" : "küçülen hilal";
  if (lit < 0.6) return waxing ? "ilk dördün" : "son dördün";
  return waxing ? "dolunaya doğru büyüyor" : "dolunaydan sonra küçülüyor";
}

/** The finding of the night: the best planet and when to look. */
export function headline(list: Track[], n: Night, zone: string): string {
  const seen = list.filter((t) => t.best && t.body !== "Moon" && !needsGlass(t.mag));
  // Most people look in the evening: what comes up after eleven has to be much brighter.
  const late = (t: Track) => (local(t.visible[0]![0], zone).hour < 12 || local(t.visible[0]![0], zone).hour === 23 ? 4 : 0);
  const best = seen.toSorted((a, b) => a.mag + late(a) - b.mag - late(b))[0];
  if (!best) return n.sunset === null && !n.dark ? "Bu gece Güneş batmıyor" : "Bu gece gezegen yok, yıldızlar var";
  const name = BODIES[best.body];
  const [from] = best.visible[0]!, to = best.visible.at(-1)![1];
  const evening = from < (n.dark?.[0] ?? n.from) + 30 * 6e4, morning = to > (n.dark?.[1] ?? n.to) - 30 * 6e4;
  if (evening && morning) return `${name} bütün gece gökyüzünde`;
  if (evening) return `${name} ${toClock(to, zone)} kadar gökyüzünde`;
  return `${name} ${fromClock(from, zone)} sonra gökyüzünde`;
}

export function moonLine(up: [number, number][], n: Night, lit: number, zone: string): string {
  const share = `yüzde ${number(lit * 100)} aydınlık`;
  if (!n.dark) return `Hava bu gece tam kararmıyor. Ay ${share}.`;
  const [from, to] = n.dark;
  const inDark = up.map(([a, b]) => [Math.max(a, from), Math.min(b, to)] as const).filter(([a, b]) => b - a > 10 * 6e4);
  const dark = `Hava ${atClock(from, zone)} kararıyor`;
  if (!inDark.length) return `${dark}, Ay bütün gece yok: yıldızlar için en iyi geceler bunlar.`;
  if (lit < 0.15) return `${dark}, ince Ay yıldızları bastırmıyor.`;
  const first = inDark[0]!, last = inDark.at(-1)!;
  if (first[0] > from + 10 * 6e4) return `${dark}, Ay ${atClock(first[0], zone)} doğuyor (${share}). Sönük yıldızlar için ondan önce bak.`;
  if (last[1] < to - 10 * 6e4) return `${dark}, Ay ${atClock(last[1], zone)} batıyor (${share}). Sönük yıldızlar için ondan sonra bak.`;
  return `${dark}, Ay bütün gece gökyüzünde (${share}): yalnızca parlak yıldızlar seçilir.`;
}

export function trackLine(t: Track, zone: string): string {
  if (!t.best) return "";
  return `En iyi ${atClock(t.best.time, zone)}: ${place(t.best)}${needsGlass(t.mag) ? ". Dürbün ister" : ""}`;
}

export function hidden(list: Track[]): string {
  const names = list.map((t) => BODIES[t.body]);
  if (!names.length) return "";
  const joined = names.length > 1 ? `${names.slice(0, -1).join(", ")} ve ${names.at(-1)}` : names[0];
  return `${joined} bu gece görünmüyor: ufkun altında, çok alçakta ya da Güneş’e çok yakın.`;
}

export function eventTitle(e: SkyEvent): string {
  switch (e.kind) {
    case "meteors": return `${SHOWERS[e.shower]![0]} göktaşı yağmuru`;
    case "sun": return e.total ? "Tam Güneş tutulması" : "Parçalı Güneş tutulması";
    case "moon": return e.total ? "Tam Ay tutulması" : "Parçalı Ay tutulması";
    case "pair": return `${BODIES[e.a]} ile ${BODIES[e.b]} yan yana`;
  }
}

export function eventLine(e: SkyEvent, zone: string, limit: number): string {
  switch (e.kind) {
    case "meteors": {
      const n = e.rate(limit);
      const rate = n < 2 ? "Senin gökyüzünde saatte en çok bir iki tane" : `Senin gökyüzünde saatte yaklaşık ${number(n < 10 ? n : Math.round(n / 5) * 5)} tane`;
      return `${rate}, en iyi ${atClock(e.time, zone)}.${e.moon > 0.5 ? " Ay ışığı sönükleri siliyor." : ""}`;
    }
    case "sun": return `${capital(atClock(e.time, zone))} Güneş’in yüzde ${number(e.covered * 100)}’${ofIt(Math.round(e.covered * 100))} örtülüyor. Sertifikalı tutulma gözlüğü olmadan bakma.`;
    case "moon": return `En iyi ${atClock(e.time, zone)}. Çıplak gözle güvenle izlenir.`;
    case "pair": return `${capital(atClock(e.time, zone))} aralarında ${e.apart < 0.7 ? "bir Ay çapından az" : `${number(e.apart, 1)} derece`} var${e.apart < 0.7 ? "" : `, yaklaşık ${["", "bir", "iki", "üç", "dört"][Math.max(1, Math.round(e.apart / 1.6))] ?? "dört"} parmak`}.`;
  }
}
