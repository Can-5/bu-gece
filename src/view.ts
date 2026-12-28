// Draws the sky on a canvas as seen when standing outside and looking in one direction.
import constellationRows from "./data/constellations.json";
import milky from "./data/milkyway.json";
import starRows from "./data/stars.json";
import { direction, frame, light, lift, PLANETS, spot, sunAltitude, turn, unit, type Place, type Spot, type Vec, type Wanderer } from "./sky.ts";
import { BODIES, COMPASS, CONSTELLATIONS, STAR_NAMES } from "./text.ts";

const RAD = Math.PI / 180;

export type Kind = "star" | "planet" | "figure" | "cloud";
export interface Thing { id: string; name: string; kind: Kind; mag: number; at: (time: number, place: Place) => Vec }

interface Star { v: Vec; mag: number; color: string; thing: Thing | null }

const tint = (bv: number) => (bv < 0 ? "#c4d4ff" : bv < 0.4 ? "#eef2ff" : bv < 0.8 ? "#fff8ea" : bv < 1.25 ? "#ffe2b8" : "#ffc793");

const stars: Star[] = (starRows as [number, number, number, number, string?][]).map(([ra, dec, mag, bv, name]) => {
  const v = unit(ra, dec);
  return { v, mag, color: tint(bv), thing: name ? { id: name, name: STAR_NAMES[name] ?? name, kind: "star", mag, at: () => v } : null };
});

const figures = (constellationRows as [string, number, number, number, [number, number][][]][]).map(([id, rank, ra, dec, lines]) => {
  const v = unit(ra, dec);
  const thing: Thing = { id, name: CONSTELLATIONS[id] ?? id, kind: "figure", mag: rank, at: () => v };
  return { thing, v, lines: lines.map((l) => l.map(([a, d]) => unit(a, d))) };
});

const clouds: Thing[] = ([
  ["Pleiades", "Ülker", 56.75, 24.12, 1.6], ["M31", "Andromeda Gökadası", 10.68, 41.27, 3.4], ["M42", "Orion Bulutsusu", 83.82, -5.39, 4],
  ["M44", "Arıkovanı", 130.05, 19.62, 3.7], ["NGC869", "Çift Küme", 34.75, 57.13, 4.3],
] as const).map(([id, name, ra, dec, mag]) => { const v = unit(ra, dec); return { id, name, kind: "cloud", mag, at: () => v }; });

const glow = (milky as [number, number, number][]).map(([ra, dec, level]) => ({ v: unit(ra, dec), level }));

export const wanderer = (body: Wanderer): Thing => ({ id: body, name: BODIES[body], kind: "planet", mag: 0, at: (t, p) => direction(body, t, p) });
const wanderers = (["Sun", "Moon", ...PLANETS] as Wanderer[]).map((body) => ({ body, thing: wanderer(body) }));

export const things: Thing[] = [
  ...wanderers.map((w) => w.thing), ...clouds, ...stars.flatMap((s) => s.thing ?? []), ...figures.filter((f) => f.lines.length).map((f) => f.thing),
];

// ---- Colours ------------------------------------------------------------------------------------------------------

type Rgb = [number, number, number];
const hex = (s: string): Rgb => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)) as Rgb;
/** Colour overhead, halfway and at the horizon for the altitude of the Sun. */
const SKY: [number, Rgb, Rgb, Rgb][] = ([
  [-18, "#0b1440", "#13225f", "#24398a"], [-12, "#101c56", "#1d3480", "#3f57a6"], [-7, "#1a3182", "#3f5cae", "#c58a94"],
  [-3, "#2b51a6", "#6d8ac6", "#f3a884"], [1, "#3f74c4", "#8db2e0", "#fbd3a8"], [10, "#3a7fd2", "#79b3ea", "#c9e4f6"],
] as const).map(([a, ...c]) => [a, ...(c.map(hex) as [Rgb, Rgb, Rgb])]);
const mix = (a: Rgb, b: Rgb, k: number): Rgb => [0, 1, 2].map((i) => a[i]! + (b[i]! - a[i]!) * k) as Rgb;
const css = (c: Rgb, alpha = 1) => `rgb(${c.map(Math.round).join(" ")} / ${alpha})`;

export function skyColors(sun: number): [string, string, string] {
  const last = SKY.at(-1)!;
  let i = SKY.findIndex(([a]) => a > sun);
  if (i < 0) return [css(last[1]), css(last[2]), css(last[3])];
  i = Math.max(1, i);
  const a = SKY[i - 1]!, b = SKY[i]!;
  const k = Math.max(0, Math.min(1, (sun - a[0]) / (b[0] - a[0])));
  return [css(mix(a[1], b[1], k)), css(mix(a[2], b[2], k)), css(mix(a[3], b[3], k))];
}

const GROUND = "#070d2b";
const PAPER = "255 255 255";

// ---- The land: the same shapes every time, changing with how dark the place is ---------------------------------------

const noise = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
const hill = (az: number) => 1.1 + 0.8 * Math.sin(az * 3 * RAD + 1) + 0.5 * Math.sin(az * 7 * RAD + 2) + 0.25 * Math.sin(az * 17 * RAD);

export interface Scene {
  time: number; place: Place;
  /** Faintest star the place allows: about 4 in a city, 6.3 far from lights. */
  limit: number;
  lines: boolean;
  az: number; alt: number; fov: number;
  selected: string | null;
}

export interface Hit { thing: Thing; x: number; y: number; r: number }

export function createView(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d")!;
  let hits: Hit[] = [];
  let scale = 1;

  const sprite = (color: string, size: number, inner = 0) => {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const g = c.getContext("2d")!;
    const r = g.createRadialGradient(size / 2, size / 2, inner, size / 2, size / 2, size / 2);
    r.addColorStop(0, color);
    r.addColorStop(1, color.replace(/\/ [\d.]+\)/, "/ 0)"));
    g.fillStyle = r;
    g.fillRect(0, 0, size, size);
    return c;
  };
  const mist = sprite("rgb(190 205 255 / 1)", 64);
  const halo = sprite("rgb(255 255 255 / 0.55)", 64);

  function draw(s: Scene, top = 0) {
    const ratio = Math.min(2, devicePixelRatio || 1);
    const W = canvas.clientWidth, H = canvas.clientHeight;
    if (canvas.width !== Math.round(W * ratio) || canvas.height !== Math.round(H * ratio)) {
      canvas.width = Math.round(W * ratio);
      canvas.height = Math.round(H * ratio);
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    hits = [];
    const cx = W / 2, cy = (H + top) / 2;
    scale = (H - top) / 2 / (2 * Math.tan((s.fov * RAD) / 4));

    // Forward, right and up of the looking direction, in east, north and up.
    const [sa, ca, sh, ch] = [Math.sin(s.az * RAD), Math.cos(s.az * RAD), Math.sin(s.alt * RAD), Math.cos(s.alt * RAD)];
    const F: Vec = [sa * ch, ca * ch, sh], R: Vec = [ca, -sa, 0], U: Vec = [-sa * sh, -ca * sh, ch];
    const look: [Vec, Vec, Vec] = [R, U, F];
    /** Stereographic: shapes keep their form up to the edge. */
    const project = (enu: Vec): [number, number, number] => {
      const [x, y, z] = turn(look, enu);
      const k = (2 * scale) / (1 + Math.max(-0.9999, z));
      return [cx + x * k, cy - y * k, z];
    };
    const horizontal = (az: number, alt: number): Vec => {
      const c = Math.cos(alt * RAD);
      return [Math.sin(az * RAD) * c, Math.cos(az * RAD) * c, Math.sin(alt * RAD)];
    };
    const m = frame(s.time, s.place);
    const raise = (v: Vec): Vec => {
      const p = spot(v);
      return p.alt < -1 || p.alt > 20 ? v : horizontal(p.az, p.alt + lift(p.alt));
    };
    const put = (v: Vec) => project(raise(turn(m, v)));
    const visible = (x: number, y: number, pad = 20) => x > -pad && x < W + pad && y > -pad && y < H + pad;

    const sun = sunAltitude(s.time, s.place);
    const night = Math.max(0, Math.min(1, (-sun - 5) / 9));
    const [high, middle, low] = skyColors(sun);

    // Sky, cut out of the land along the hills.
    ctx.fillStyle = GROUND;
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.beginPath();
    for (let a = 0; a < 360; a += 1) {
      const [x, y] = project(horizontal(s.az - 180 + a, hill(s.az - 180 + a)));
      a ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.closePath();
    ctx.clip();
    const yOf = (alt: number) => project(horizontal(s.az, alt))[1];
    const y0 = yOf(0), y90 = Math.min(yOf(89.9), y0 - 1);
    const sky = ctx.createLinearGradient(0, y0, 0, y90);
    for (const [alt, color] of [[0, low], [28, middle], [89.9, high]] as const) sky.addColorStop(Math.max(0, Math.min(1, (yOf(alt) - y0) / (y90 - y0))), color);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // Afterglow above the place where the Sun is.
    const S = project(turn(m, direction("Sun", s.time, s.place)));
    if (sun > -17 && sun < 12 && S[2] > -0.3) {
      const r = scale * 1.1, k = 0.6 * Math.max(0, 1 - Math.abs(sun + 3) / 14);
      const g = ctx.createRadialGradient(S[0], S[1], 0, S[0], S[1], r);
      g.addColorStop(0, `rgb(255 176 120 / ${k})`);
      g.addColorStop(1, "rgb(255 150 120 / 0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }

    const moonV = direction("Moon", s.time, s.place);
    const moonUp = spot(turn(m, moonV)).alt > 0;
    const moonLight = light("Moon", s.time);
    const limit = Math.min(s.limit, moonUp ? 6.5 - 1.7 * moonLight.lit : 7) + Math.log2(75 / s.fov) * 0.7 - (1 - night) * 7;

    // Milky Way.
    const milkyAlpha = Math.max(0, Math.min(1, (limit - 4.6) / 1.6)) * 0.055;
    if (milkyAlpha > 0.004) {
      const size = scale * 0.17;
      for (const { v, level } of glow) {
        const [x, y, z] = project(turn(m, v));
        if (z < 0 || !visible(x, y, size)) continue;
        ctx.globalAlpha = milkyAlpha * level;
        ctx.drawImage(mist, x - size / 2, y - size / 2, size, size);
      }
      ctx.globalAlpha = 1;
    }

    // Constellation lines.
    if (s.lines && night > 0.2) {
      for (const f of figures) {
        const on = s.selected === f.thing.id;
        ctx.strokeStyle = on ? "#5fd6cb" : `rgb(126 196 214 / ${0.34 * night})`;
        ctx.lineWidth = on ? 2 : 1;
        ctx.beginPath();
        for (const line of f.lines) {
          const points = line.map(put);
          if (points.some((p) => p[2] < 0)) continue;
          points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        }
        ctx.stroke();
      }
    }

    // Stars, brightest first, so the loop ends at the faintest that can be seen.
    const named: { star: Star; x: number; y: number }[] = [];
    for (const star of stars) {
      if (star.mag > limit) break;
      const p = turn(look, raise(turn(m, star.v)));
      if (p[2] < -0.2) continue;
      const k = (2 * scale) / (1 + p[2]);
      const x = cx + p[0] * k, y = cy - p[1] * k;
      if (!visible(x, y)) continue;
      const r = Math.max(0.55, 2.9 - star.mag * 0.52) * Math.min(1.5, (75 / s.fov) ** 0.25);
      ctx.globalAlpha = Math.max(0.25, Math.min(1, (limit - star.mag) / 1.6));
      if (star.mag < 1.8) ctx.drawImage(halo, x - r * 4.5, y - r * 4.5, r * 9, r * 9);
      ctx.fillStyle = star.color;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 7);
      ctx.fill();
      if (star.thing) named.push({ star, x, y });
    }
    ctx.globalAlpha = 1;

    // Behind the words at the top the sky is calm.
    if (top > 60) {
      const veil = ctx.createLinearGradient(0, 0, 0, top + 50), base = high.replace(/ 1\)$/, "");
      veil.addColorStop(0, `${base} 0.92)`);
      veil.addColorStop(top / (top + 50), `${base} 0.8)`);
      veil.addColorStop(1, `${base} 0)`);
      ctx.fillStyle = veil;
      ctx.fillRect(0, 0, W, top + 50);
    }

    for (const c of clouds) {
      if (c.mag > limit) continue;
      const [x, y, z] = put(c.at(s.time, s.place));
      if (z < 0 || !visible(x, y)) continue;
      ctx.drawImage(halo, x - 9, y - 9, 18, 18);
      hits.push({ thing: c, x, y, r: 14 });
    }

    const underButtons = (right: number, y: number) => right > W - Math.max(16, W * 0.04) - 80 && y > H - 226 && y < H - 54;
    // Names keep clear of each other. The ones placed first win.
    const taken: [number, number, number, number][] = [];
    const write = (text: string, x: number, y: number, color: string, font: string, centered = false) => {
      ctx.font = font;
      const w = ctx.measureText(text).width, h = 18;
      const box: [number, number, number, number] = [centered ? x - w / 2 : x, y - h / 2, w, h];
      if (box[0] < 4 || box[0] + w > W - 4 || y < top + 14 || underButtons(box[0] + w, y)) return false;
      if (taken.some((b) => box[0] < b[0] + b[2] + 6 && b[0] < box[0] + w + 6 && box[1] < b[1] + b[3] && b[1] < box[1] + h)) return false;
      taken.push(box);
      ctx.fillStyle = color;
      ctx.textBaseline = "middle";
      ctx.fillText(text, box[0], y);
      return true;
    };
    const sans = (size: number, weight = 500) => `${weight} ${size}px "Alegreya Sans", sans-serif`;

    // Sun, Moon and planets.
    const marks = wanderers.flatMap(({ body, thing }) => {
      const v = thing.at(s.time, s.place);
      const enu = raise(turn(m, v));
      const [x, y, z] = project(enu);
      if (z < 0 || !visible(x, y, 40) || spot(enu).alt < -1) return [];
      return [{ body, thing, x, y, enu, mag: body === "Moon" ? -12 : body === "Sun" ? -26 : light(body, s.time).mag }];
    }).sort((a, b) => a.mag - b.mag);
    for (const p of marks) {
      const dimmed = p.mag > Math.max(limit, p.mag < -3 ? 0 : -9);
      if (p.body === "Sun") {
        ctx.drawImage(halo, p.x - 70, p.y - 70, 140, 140);
        ctx.fillStyle = "#fff6dc";
        ctx.beginPath(); ctx.arc(p.x, p.y, 15, 0, 7); ctx.fill();
      } else if (p.body === "Moon") {
        const toSun = turn(m, direction("Sun", s.time, s.place));
        const near = project(p.enu.map((c, i) => c + 0.02 * toSun[i]!) as Vec);
        moon(p.x, p.y, Math.max(15, scale * 0.0045), moonLight.lit, Math.atan2(near[1] - p.y, near[0] - p.x), night);
      } else {
        // Too faint for this sky: a ring marks the spot instead of a light.
        const r = Math.max(2.6, 4.6 - p.mag * 0.55);
        ctx.fillStyle = { Mars: "#ff9d6e", Saturn: "#ffe3a6", Jupiter: "#fff1d6", Uranus: "#a9ecee", Neptune: "#9dbcff", Mercury: "#e8dfd6" }[p.body as string] ?? "#ffffff";
        ctx.strokeStyle = ctx.fillStyle;
        ctx.lineWidth = 1.4;
        if (!dimmed) ctx.drawImage(halo, p.x - r * 4, p.y - r * 4, r * 8, r * 8);
        ctx.beginPath(); ctx.arc(p.x, p.y, dimmed ? 4 : r, 0, 7);
        dimmed ? ctx.stroke() : ctx.fill();
      }
      const gap = p.body === "Moon" || p.body === "Sun" ? 24 : 12;
      write(p.thing.name, p.x + gap, p.y, "#ffffff", sans(17, 700)) || write(p.thing.name, p.x - gap - ctx.measureText(p.thing.name).width, p.y, "#ffffff", sans(17, 700));
      hits.unshift({ thing: p.thing, x: p.x, y: p.y, r: 24 });
    }
    const nameLimit = 1.35 + Math.log2(75 / s.fov) * 1.6;
    for (const { star, x, y } of named) {
      hits.push({ thing: star.thing!, x, y, r: 12 });
      if (star.mag < nameLimit || s.selected === star.thing!.id) write(star.thing!.name, x + 9, y, `rgb(${PAPER} / 0.86)`, sans(15));
    }
    for (const c of hits.filter((h) => h.thing.kind === "cloud")) if (c.thing.mag < nameLimit + 2 || s.selected === c.thing.id) write(c.thing.name, c.x + 11, c.y, `rgb(${PAPER} / 0.86)`, sans(15));
    if (s.lines && night > 0.2) {
      for (const f of figures) {
        if (!f.lines.length || (f.thing.mag > (s.fov < 50 ? 3 : s.fov < 85 ? 2 : 1) && s.selected !== f.thing.id)) continue;
        const enu = turn(m, f.v), [x, y, z] = project(enu);
        if (z < 0 || !visible(x, y, 0) || spot(enu).alt < 4) continue;
        if (write(f.thing.name, x, y, s.selected === f.thing.id ? "#7be6dc" : `rgb(133 205 219 / ${0.9 * night})`, `italic 500 17px "Alegreya", serif`, true)) hits.push({ thing: f.thing, x, y, r: 26 });
      }
    }
    ctx.restore();

    land(s, project, horizontal, visible, night);

    // Directions, on the ground.
    COMPASS.forEach((name, i) => {
      const [x, y, z] = project(horizontal(i * 45, -3.2));
      if (z < 0.05 || !visible(x, y, 0) || underButtons(x + 34, y)) return;
      ctx.font = sans(i % 2 ? 15 : 18, i % 2 ? 500 : 800);
      ctx.fillStyle = i % 2 ? "#b9c4ea" : "#ffffff";
      ctx.textAlign = "center";
      ctx.fillText(name.charAt(0).toLocaleUpperCase("tr") + name.slice(1), x, y);
      ctx.textAlign = "start";
    });

    const chosen = things.find((t) => t.id === s.selected);
    if (chosen && chosen.kind !== "figure") {
      const v = raise(turn(m, chosen.at(s.time, s.place)));
      const [x, y, z] = project(v);
      if (z > 0 && spot(v).alt > -1) {
        ctx.strokeStyle = "#ff6b52";
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(x, y, chosen.id === "Moon" ? 26 : 17, 0, 7); ctx.stroke();
      }
    }
  }

  function moon(x: number, y: number, r: number, lit: number, angle: number, night: number) {
    ctx.save();
    if (night > 0) { ctx.globalAlpha = lit * 0.7 * night; ctx.drawImage(halo, x - r * 5, y - r * 5, r * 10, r * 10); ctx.globalAlpha = 1; }
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = night > 0.3 ? "#2b3a78" : "rgb(255 255 255 / 0.12)";
    ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
    // The lit part: a half disc towards the Sun, and half an ellipse that adds to it or cuts into it.
    ctx.beginPath();
    ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
    ctx.ellipse(0, 0, Math.abs(2 * lit - 1) * r, r, 0, Math.PI / 2, -Math.PI / 2, lit < 0.5);
    ctx.fillStyle = "#fbf4e2";
    ctx.fill();
    ctx.clip();
    ctx.rotate(-angle);
    ctx.fillStyle = "rgb(176 170 170 / 0.45)";
    for (const [mx, my, mr] of [[-0.35, -0.35, 0.3], [0.2, -0.4, 0.22], [0.42, -0.1, 0.2], [-0.5, 0.12, 0.26], [-0.12, 0.35, 0.16]] as const) {
      ctx.beginPath(); ctx.arc(mx * r, my * r, mr * r, 0, 7); ctx.fill();
    }
    ctx.restore();
  }

  function land(s: Scene, project: (v: Vec) => [number, number, number], horizontal: (az: number, alt: number) => Vec, visible: (x: number, y: number, pad?: number) => boolean, night: number) {
    const shape = (points: [number, number][], color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      points.forEach(([az, alt], i) => { const [x, y] = project(horizontal(az, alt)); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
      ctx.fill();
    };
    const built = s.limit < 4.5 ? 0.8 : s.limit < 5.5 ? 0.22 : 0.03;
    for (let i = 0; i < 240; i++) {
      const az = i * 1.5, base = hill(az) - 0.6;
      const [x, y, z] = project(horizontal(az, base));
      if (z < 0.1 || !visible(x, y, 80)) continue;
      if (noise(i) < built) {
        const w = 0.5 + noise(i + 500) * 0.7, h = built > 0.5 ? 1 + noise(i + 900) * 2.6 : 0.8 + noise(i + 900) * 0.6;
        const roof = built < 0.5;
        shape([[az - w, base], [az - w, base + h], ...(roof ? [[az, base + h + 0.6] as [number, number]] : []), [az + w, base + h], [az + w, base]], GROUND);
        for (let k = 0; k < (roof ? 1 : 5); k++) {
          if (noise(i * 7 + k) > 0.35 + night * 0.25) continue;
          const wx = az + (noise(i * 11 + k) - 0.5) * w * 1.4, wy = base + 0.75 + noise(i * 13 + k) * Math.max(0, h - 1);
          shape([[wx, wy], [wx, wy + 0.24], [wx + 0.16, wy + 0.24], [wx + 0.16, wy]], "#ffd9a0");
        }
      } else if (noise(i + 200) < 0.42) {
        // Poplars, in rows as along a stream.
        const h = 1.8 + noise(i + 300) * 1.8, w = 0.26;
        shape([[az - w * 0.5, base], [az - w, base + h * 0.4], [az - w * 0.6, base + h * 0.8], [az, base + h], [az + w * 0.6, base + h * 0.8], [az + w, base + h * 0.4], [az + w * 0.5, base]], GROUND);
      }
    }
  }

  return {
    draw,
    hit(x: number, y: number): Thing | null {
      const near = hits.map((h) => ({ h, d: Math.hypot(h.x - x, h.y - y) - (h.thing.kind === "planet" ? 8 : 0) })).filter(({ h, d }) => d < h.r).sort((a, b) => a.d - b.d)[0];
      return near?.h.thing ?? null;
    },
    /** Degrees per pixel in the middle of the picture. */
    grain: () => 1 / scale / RAD,
  };
}

export type { Spot };
