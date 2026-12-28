import "@fontsource/alegreya/latin-700.css";
import "@fontsource/alegreya/latin-ext-700.css";
import "@fontsource/alegreya/latin-500-italic.css";
import "@fontsource/alegreya/latin-ext-500-italic.css";
import "@fontsource/alegreya-sans/latin-500.css";
import "@fontsource/alegreya-sans/latin-ext-500.css";
import "@fontsource/alegreya-sans/latin-700.css";
import "@fontsource/alegreya-sans/latin-ext-700.css";
import "./style.css";
import { findPlaces, label, likelyPlace, nearest, plain } from "./places.ts";
import { constellation, eclipses, light, meetings, meteors, night, riseSet, seen, sunAltitude, tonight, tracks, type Night, type Place, type SkyEvent, type Track, type Wanderer } from "./sky.ts";
import { atClock, BODIES, brightness, capital, clock, CONSTELLATIONS, day, eventLine, eventTitle, headline, height, hidden, moonLine, moonShape, place as placeWords, trackLine } from "./text.ts";
import { addDays, HOUR, MINUTE } from "./time.ts";
import { createView, skyColors, things, type Scene, type Thing } from "./view.ts";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>("view"), slider = $<HTMLInputElement>("time");
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const KEY = "bu-gece";

interface Saved { place: Place; limit: number; lines: boolean; red: boolean }
/** What a page that hosts this one keeps when it loads a new version. */
interface Kept { date: string; time: number; az: number; alt: number; fov: number; selected: string | null }
interface Hot { snapshot?(make: () => Kept): void; ready?(start: (data?: Partial<Kept>) => void): void; data?: Partial<Kept> }
const hot = (window as { claude?: { hot?: Hot } }).claude?.hot;

function load(): Saved {
  const fresh: Saved = { place: likelyPlace(), limit: 4, lines: true, red: false };
  try {
    const old = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Saved> | null;
    if (old && typeof old.place?.lat === "number" && typeof old.place.lon === "number") {
      new Intl.DateTimeFormat("tr", { timeZone: old.place.zone });
      return { ...fresh, ...old };
    }
  } catch { /* Storage is closed or holds something else: start fresh. */ }
  return fresh;
}

const saved = load();
const scene: Scene = { time: 0, place: saved.place, limit: saved.limit, lines: saved.lines, az: 180, alt: 30, fov: 75, selected: null };
const view = createView(canvas);
let shown: Night;
let list: Track[] = [];
let live = false;
let playing = 0;

function save() {
  try { localStorage.setItem(KEY, JSON.stringify({ place: scene.place, limit: scene.limit, lines: scene.lines, red: $<HTMLInputElement>("red").checked } satisfies Saved)); } catch { /* Works without. */ }
}

// ---- Drawing: at most once per frame -----------------------------------------------------------------------------

let waiting = false;
function paint() {
  if (waiting) return;
  waiting = true;
  requestAnimationFrame(() => {
    waiting = false;
    const full = document.body.classList.contains("full");
    view.draw(scene, full ? 40 : Math.min(canvas.clientHeight * 0.4, document.querySelector("header")!.offsetHeight));
  });
}

const share = (t: number) => ((t - shown.from) / (shown.to - shown.from)) * 100;

function setTime(t: number, isLive = false) {
  live = isLive;
  scene.time = Math.max(shown.from, Math.min(shown.to, t));
  slider.value = String(scene.time);
  const text = clock(scene.time, scene.place.zone);
  slider.setAttribute("aria-valuetext", text);
  $("clock").textContent = text;
  const track = slider.parentElement!;
  $("needle").style.left = `${track.offsetLeft + (track.offsetWidth * share(scene.time)) / 100}px`;
  const onTonight = shown.date === tonight(Date.now(), scene.place);
  const inside = Date.now() >= shown.from && Date.now() <= shown.to;
  $("now").textContent = onTonight && inside ? "Şimdi" : "Bu gece";
  $<HTMLButtonElement>("now").disabled = onTonight && (inside ? live : !playing && Math.abs(scene.time - evening()) < MINUTE);
  card();
  paint();
}

/** A good first look: an hour into the darkness. */
const evening = () => Math.min(shown.to, (shown.dark?.[0] ?? shown.from) + HOUR);

function setNight(date: string, time?: number) {
  stop();
  shown = night(date, scene.place);
  list = tracks(shown, scene.place);
  slider.min = String(shown.from);
  slider.max = String(shown.to);
  $("date-text").textContent = day(date);
  $<HTMLInputElement>("date").value = date;
  $("place").textContent = label(scene.place);
  $("finding").textContent = headline(list, shown, scene.place.zone);
  const moon = list.find((t) => t.body === "Moon")!;
  $("moonline").textContent = moonLine(moon.up, shown, light("Moon", (shown.from + shown.to) / 2).lit, scene.place.zone);
  rows(moon);
  const now = Date.now(), inside = now >= shown.from && now <= shown.to;
  setTime(time ?? (inside ? now : evening()), time === undefined && inside);
}

function goTonight() { setNight(tonight(Date.now(), scene.place)); }

// ---- The chart ------------------------------------------------------------------------------------------------------

function make<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
}

function rows(moon: Track) {
  const zone = scene.place.zone;
  const planets = list.filter((t) => t.body !== "Moon");
  const good = planets.filter((t) => t.best).sort((a, b) => a.mag - b.mag);
  const span = (tag: "b" | "i", [a, b]: [number, number]) => {
    const e = make(tag);
    e.style.left = `${share(a)}%`;
    e.style.width = `${share(b) - share(a)}%`;
    return e;
  };
  const row = (t: Track, words: string) => {
    const name = make("button", { className: "name" }, BODIES[t.body]);
    name.dataset.body = t.body;
    name.onclick = () => { stop(); if (t.best) setTime(t.best.time); choose(t.body, true); };
    const track = make("div", { className: "track" }, ...t.up.map((r) => span("i", r)), ...t.visible.map((r) => span("b", r)));
    if (t.best && t.body !== "Moon") {
      const dot = make("u");
      const [a, b] = t.visible.find(([x, y]) => t.best!.time >= x && t.best!.time <= y)!;
      dot.style.left = `clamp(${share(a)}% + 9px, ${share(t.best.time)}%, ${share(b)}% - 9px)`;
      track.append(dot);
    }
    return make("div", { className: `row${t.body === "Moon" ? " moon" : t.mag > 5.3 ? " glass" : ""}` }, name, track, make("span", { className: "say" }, words));
  };
  const l = light("Moon", (shown.from + shown.to) / 2);
  const { rise, set } = riseSet("Moon", scene.place, shown.from, shown.to);
  const times = [rise && [rise, `${atClock(rise, zone)} doğuyor`] as const, set && [set, `${atClock(set, zone)} batıyor`] as const].filter((x) => !!x).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  const share100 = `Yüzde ${Math.round(l.lit * 100)} aydınlık, ${moonShape(l.lit, l.waxing)}`;
  $("rows").replaceChildren(row(moon, [share100, ...times].join(", ")), ...good.map((t) => row(t, trackLine(t, zone))));
  $("hidden").textContent = hidden(planets.filter((t) => !t.best));

  const marks: Node[] = [];
  const width = $("hours").clientWidth, hours = (shown.to - shown.from) / HOUR;
  const step = width / hours < 26 ? 3 : width / hours < 46 ? 2 : 1;
  for (let t = Math.ceil(shown.from / HOUR) * HOUR; t <= shown.to; t += HOUR) {
    const text = clock(t, zone), h = Number(text.slice(0, 2));
    if (h % step || share(t) < 2 || share(t) > 98) continue;
    const e = make("span", {}, text.endsWith("00") ? String(h) : text);
    e.style.left = `${share(t)}%`;
    marks.push(e);
  }
  $("hours").replaceChildren(...marks);

  const strip = $<HTMLCanvasElement>("strip"), g = strip.getContext("2d")!;
  strip.width = 200; strip.height = 1;
  for (let x = 0; x < 200; x++) {
    g.fillStyle = skyColors(sunAltitude(shown.from + ((x + 0.5) / 200) * (shown.to - shown.from), scene.place))[1];
    g.fillRect(x, 0, 1, 1);
  }
}

// Dragging on any row moves the time, as on the strip above.
$("rows").addEventListener("pointerdown", (e) => {
  const track = (e.target as HTMLElement).closest<HTMLElement>(".track");
  if (!track || e.button) return;
  const move = (x: number) => { const r = track.getBoundingClientRect(); setTime(shown.from + Math.max(0, Math.min(1, (x - r.left) / r.width)) * (shown.to - shown.from)); };
  stop();
  move(e.clientX);
  track.setPointerCapture(e.pointerId);
  track.onpointermove = (m) => move(m.clientX);
  track.onpointerup = track.onpointercancel = () => { track.onpointermove = null; };
});
slider.oninput = () => { stop(); setTime(Number(slider.value)); };

function stop() {
  cancelAnimationFrame(playing);
  playing = 0;
  $("play").textContent = "Geceyi oynat";
  $("play").setAttribute("aria-pressed", "false");
}
$("play").onclick = () => {
  if (playing) { stop(); return; }
  if (scene.time > shown.to - 5 * MINUTE) setTime(shown.from);
  $("play").textContent = "Durdur";
  $("play").setAttribute("aria-pressed", "true");
  let last = performance.now();
  const step = (now: number) => {
    // A whole night takes about 25 seconds.
    const t = scene.time + ((now - last) / 25_000) * (shown.to - shown.from);
    last = now;
    playing = requestAnimationFrame(step);
    setTime(t);
    if (t >= shown.to) stop();
  };
  playing = requestAnimationFrame(step);
};

// ---- Looking around ----------------------------------------------------------------------------------------------------

let turning = 0;
function lookAt(az: number, alt: number, fov = scene.fov) {
  cancelAnimationFrame(turning);
  const from = { az: scene.az, alt: scene.alt, fov: scene.fov };
  const to = { az: from.az + ((((az - from.az) % 360) + 540) % 360) - 180, alt: Math.max(5, Math.min(85, alt)), fov };
  const start = performance.now(), time = calm.matches ? 1 : 700;
  const step = (now: number) => {
    const k = Math.max(0, Math.min(1, (now - start) / time)), e = 1 - (1 - k) ** 3;
    scene.az = from.az + (to.az - from.az) * e;
    scene.alt = from.alt + (to.alt - from.alt) * e;
    scene.fov = from.fov + (to.fov - from.fov) * e;
    paint();
    if (k < 1) turning = requestAnimationFrame(step);
  };
  turning = requestAnimationFrame(step);
}
function turnBy(az: number, alt: number) {
  cancelAnimationFrame(turning);
  scene.az = (scene.az + az + 360) % 360;
  scene.alt = Math.max(5, Math.min(85, scene.alt + alt));
  paint();
}
function zoom(factor: number, smooth = false) {
  const fov = Math.max(14, Math.min(120, scene.fov * factor));
  if (smooth) lookAt(scene.az, scene.alt, fov);
  else { scene.fov = fov; paint(); }
}

const fingers = new Map<number, { x: number; y: number }>();
let moved = 0;
canvas.addEventListener("pointerdown", (e) => {
  if (e.button) return;
  if (!fingers.size) moved = 0;
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener("pointermove", (e) => {
  const f = fingers.get(e.pointerId);
  if (!f) { canvas.style.cursor = view.hit(e.offsetX, e.offsetY) ? "pointer" : ""; return; }
  const dx = e.clientX - f.x, dy = e.clientY - f.y;
  const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1];
  if (other) {
    const before = Math.hypot(f.x - other.x, f.y - other.y), after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
    if (after > 10) zoom(before / after);
    moved = 99;
  }
  f.x = e.clientX;
  f.y = e.clientY;
  moved += Math.hypot(dx, dy);
  if (moved < 5) return;
  const g = view.grain() / (other ? 2 : 1);
  // On a page that scrolls, a finger moving up or down belongs to the page.
  const upDown = e.pointerType !== "touch" || document.body.classList.contains("full");
  turnBy((-dx * g) / Math.max(0.3, Math.cos((scene.alt * Math.PI) / 180)), upDown ? dy * g : 0);
});
const release = (e: PointerEvent) => {
  const known = fingers.delete(e.pointerId);
  if (known && e.type === "pointerup" && moved < 5) {
    const box = canvas.getBoundingClientRect();
    choose(view.hit(e.clientX - box.left, e.clientY - box.top)?.id ?? null);
  }
};
canvas.addEventListener("pointerup", release);
canvas.addEventListener("pointercancel", release);
canvas.addEventListener("wheel", (e) => {
  if (!e.ctrlKey && !document.body.classList.contains("full")) return;
  e.preventDefault();
  zoom(Math.exp(e.deltaY * 0.0015));
}, { passive: false });
canvas.addEventListener("keydown", (e) => {
  const step = scene.fov / 12;
  const act: Record<string, () => void> = {
    ArrowLeft: () => turnBy(-step, 0), ArrowRight: () => turnBy(step, 0), ArrowUp: () => turnBy(0, step), ArrowDown: () => turnBy(0, -step),
    "+": () => zoom(0.8), "=": () => zoom(0.8), "-": () => zoom(1.25),
  };
  if (!act[e.key] || e.ctrlKey || e.metaKey) return;
  e.preventDefault();
  act[e.key]!();
});
$("in").onclick = () => zoom(0.7, true);
$("out").onclick = () => zoom(1.43, true);

function setFull(on: boolean) {
  document.body.classList.toggle("full", on);
  $("full").setAttribute("aria-pressed", String(on));
  $("full").textContent = on ? "Küçült" : "Büyüt";
  if (on) scrollTo(0, 0);
  setTime(scene.time, live);
}
$("full").onclick = () => setFull(!document.body.classList.contains("full"));

// ---- What is chosen ----------------------------------------------------------------------------------------------------

function choose(id: string | null, turnTo = false) {
  scene.selected = id;
  const thing = things.find((t) => t.id === id);
  if (thing && turnTo) {
    const s = seen(thing.at(scene.time, scene.place), scene.time, scene.place);
    // Below the thing itself, so the horizon stays in the picture to measure from.
    lookAt(s.az, Math.max(26, s.alt - 22), 75);
    if (canvas.getBoundingClientRect().bottom < innerHeight * 0.5) scrollTo({ top: 0, behavior: calm.matches ? "auto" : "smooth" });
  }
  card();
  paint();
}

function details(thing: Thing): string[] {
  const { time, place } = scene, v = thing.at(time, place), s = seen(v, time, place);
  const lines = [s.alt < 0 ? "Şu anda ufkun altında." : `${capital(placeWords(s))}.`];
  const isBody = thing.kind === "planet";
  const l = isBody ? light(thing.id as Wanderer, time) : null;
  if (thing.id === "Moon") lines.push(`Yüzde ${Math.round(l!.lit * 100)} aydınlık, ${moonShape(l!.lit, l!.waxing)}. Uzaklığı ${new Intl.NumberFormat("tr").format(Math.round((l!.distance * 149597.8707)) * 1000)} km.`);
  else if (thing.id === "Sun") lines.push("Güneş’e çıplak gözle, dürbünle ya da teleskopla asla doğrudan bakma.");
  else if (l) lines.push(`${capital(brightness(l.mag))}. ${CONSTELLATIONS[constellation(v)] ?? ""} takımyıldızında. Işığı bize ${Math.round((l.distance * 499.004784) / 60)} dakikada geliyor.`);
  else if (thing.kind !== "figure") lines.push(`${capital(brightness(thing.mag))}. ${CONSTELLATIONS[constellation(v)] ?? ""} takımyıldızında.`);
  if (thing.kind !== "figure") {
    const { rise, set } = riseSet(isBody ? (thing.id as Wanderer) : v, place, shown.from, shown.to);
    const parts = [rise && ([rise, `${atClock(rise, place.zone)} doğuyor`] as const), set && ([set, `${atClock(set, place.zone)} batıyor`] as const)].filter((p) => !!p).sort((a, b) => a[0] - b[0]).map((p) => p[1]);
    lines.push(parts.length ? `Bu gece ${parts.join(", ")}.` : s.alt > 0 ? "Bütün gece ufkun üstünde." : "Bu gece buradan görünmüyor.");
  }
  return lines;
}

let cardText = "";
function card() {
  document.querySelectorAll<HTMLElement>("[data-body]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.body === scene.selected)));
  const thing = things.find((t) => t.id === scene.selected);
  $("card").hidden = !thing;
  if (!thing) { cardText = ""; return; }
  const lines = details(thing), text = thing.id + lines.join();
  if (text === cardText) return;
  cardText = text;
  const close = make("button", { ariaLabel: "Kapat" }, "×");
  close.onclick = () => { choose(null); canvas.focus(); };
  $("card").replaceChildren(make("h2", {}, thing.name), close, ...lines.map((l) => make("p", {}, l)));
}

// ---- Pickers -------------------------------------------------------------------------------------------------------------

function picker<T>(name: string, search: (q: string) => T[], show: (item: T) => [string, string], pick: (item: T) => void) {
  const button = $(name), panel = $(`${name}-panel`), input = $<HTMLInputElement>(`${name}-find`), ul = $(`${name}-list`);
  const open = (on: boolean) => {
    panel.hidden = !on;
    button.setAttribute("aria-expanded", String(on));
    if (on) { input.value = ""; fill(); input.focus(); }
  };
  const fill = () => {
    const items = search(input.value);
    ul.replaceChildren(...items.map((item) => {
      const [text, note] = show(item);
      const b = make("button", {}, text, make("small", {}, note));
      b.onclick = () => { open(false); button.focus(); pick(item); };
      return make("li", {}, b);
    }));
    if (!items.length) ul.replaceChildren(make("li", { className: "note" }, "Bulunamadı. Yazımı kontrol et ya da yakındaki daha büyük bir yeri dene."));
    if (!items.length) (ul.firstElementChild as HTMLElement).style.padding = "8px 14px";
  };
  button.onclick = () => open(panel.hidden);
  input.oninput = fill;
  panel.parentElement!.addEventListener("keydown", (e) => {
    if (panel.hidden) return;
    const buttons = [...ul.querySelectorAll("button")], at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "Escape") { e.stopPropagation(); open(false); button.focus(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); buttons[Math.min(at + 1, buttons.length - 1)]?.focus(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); (at <= 0 ? input : buttons[at - 1])?.focus(); }
    else if (e.key === "Enter" && document.activeElement === input) { e.preventDefault(); buttons[0]?.click(); }
  });
  addEventListener("pointerdown", (e) => { if (!panel.hidden && !panel.parentElement!.contains(e.target as Node)) open(false); });
  return open;
}

function setPlace(p: Place) {
  scene.place = p;
  save();
  goTonight();
  choose(null);
  calendar();
}
const placeOpen = picker("place", findPlaces, (p) => [p.name, p.country === "TR" ? "" : label(p).split(", ").at(-1)!], setPlace);

const height_ = (t: Thing) => seen(t.at(scene.time, scene.place), scene.time, scene.place).alt;
picker<Thing>("find", (q) => {
  const key = plain(q.trim());
  if (!key) return things.filter((t) => t.kind !== "figure" && t.id !== "Sun" && height_(t) > 5).slice(0, 8);
  const match = things.filter((t) => plain(t.name).includes(key) || (t.kind !== "figure" && plain(t.id).includes(key)));
  return match.sort((a, b) => Number(plain(b.name).startsWith(key)) - Number(plain(a.name).startsWith(key))).slice(0, 8);
}, (t) => { const h = height_(t); return [t.name, h > 0 ? height(h) : "ufkun altında"]; }, (t) => { stop(); choose(t.id, true); });

// A framed page may not ask for the location, so there the button would do nothing.
$("locate").hidden = !("geolocation" in navigator) || window.top !== window;
$("locate").onclick = () => {
  $("place-note").textContent = "Konum alınıyor.";
  navigator.geolocation.getCurrentPosition(({ coords }) => {
    $("place-note").textContent = "";
    placeOpen(false);
    setPlace({ ...nearest(coords.latitude, coords.longitude), lat: coords.latitude, lon: coords.longitude });
  }, () => { $("place-note").textContent = "Konum alınamadı. Şehrini yukarıya yazabilirsin."; }, { timeout: 15_000 });
};

// ---- The coming year -----------------------------------------------------------------------------------------------------

let events: SkyEvent[] = [];
let round = 0;
/** Works in short turns, so the sky stays smooth meanwhile. */
async function calendar() {
  const mine = ++round, { place } = scene, start = Date.now();
  $("next-state").hidden = false;
  $("events").replaceChildren();
  const pause = () => new Promise((r) => setTimeout(r));
  await pause();
  const found = [...meteors(start, place)];
  await pause();
  found.push(...eclipses(start, place));
  const run = meetings(start, place);
  for (;;) {
    const until = performance.now() + 12;
    let step = run.next();
    while (!step.done && performance.now() < until) step = run.next();
    if (step.done) { found.push(...step.value); break; }
    await pause();
    if (mine !== round) return;
  }
  if (mine !== round) return;
  events = found.sort((a, b) => a.time - b.time);
  $("next-state").hidden = true;
  showEvents();
}
function showEvents() {
  const { zone } = scene.place;
  $("events").replaceChildren(...events.map((e) => {
    const b = make("button", {}, make("time", { dateTime: e.night }, day(e.night, "short")), make("strong", {}, eventTitle(e)), make("span", {}, eventLine(e, zone, scene.limit)));
    b.onclick = () => {
      const byDay = e.time < night(e.night, scene.place).from;
      setNight(e.night, e.time);
      if (byDay) showDay(e.time);
      const s = seen(e.look, scene.time, scene.place);
      choose(e.kind === "sun" ? "Sun" : e.kind === "moon" ? "Moon" : e.kind === "pair" ? e.b : null);
      lookAt(s.az, Math.max(24, s.alt), e.kind === "pair" ? 40 : 75);
      scrollTo({ top: 0, behavior: calm.matches ? "auto" : "smooth" });
    };
    return make("li", {}, b);
  }));
}
/** An eclipse of the Sun happens by day, outside the night on the chart. */
function showDay(time: number) {
  shown = { ...shown, from: time - 90 * MINUTE };
  list = tracks(shown, scene.place);
  slider.min = String(shown.from);
  rows(list.find((t) => t.body === "Moon")!);
  setTime(time);
}

// ---- Everything else ----------------------------------------------------------------------------------------------------

$("before").onclick = () => setNight(addDays(shown.date, -1));
$("after").onclick = () => setNight(addDays(shown.date, 1));
$<HTMLInputElement>("date").onclick = (e) => { try { (e.target as HTMLInputElement).showPicker(); } catch { /* The browser opens it its own way. */ } };
$<HTMLInputElement>("date").onchange = (e) => {
  const { value } = e.target as HTMLInputElement;
  if (/^(19|20|21)\d\d-/.test(value)) setNight(value);
};
$("now").onclick = goTonight;
$<HTMLSelectElement>("dark").onchange = (e) => { scene.limit = Number((e.target as HTMLSelectElement).value); save(); showEvents(); paint(); };
$<HTMLInputElement>("lines").onchange = (e) => { scene.lines = (e.target as HTMLInputElement).checked; save(); paint(); };
$<HTMLInputElement>("red").onchange = (e) => { $("redlight").hidden = !(e.target as HTMLInputElement).checked; save(); };
addEventListener("keydown", (e) => { if (e.key === "Escape" && document.body.classList.contains("full")) setFull(false); });

let width = 0;
const size = new ResizeObserver(() => {
  if (!shown) return;
  if (width !== innerWidth) { width = innerWidth; rows(list.find((t) => t.body === "Moon")!); }
  setTime(scene.time, live);
});
size.observe(canvas);
setInterval(() => {
  if (document.hidden) return;
  if (live && Date.now() > shown.to) goTonight();
  else if (live) setTime(Date.now(), true);
}, 20_000);

let started = false;
function start(kept: Partial<Kept> = {}) {
  if (started) return;
  started = true;
  $<HTMLSelectElement>("dark").value = String(scene.limit);
  $<HTMLInputElement>("lines").checked = scene.lines;
  $<HTMLInputElement>("red").checked = saved.red;
  $("redlight").hidden = !saved.red;
  if (kept.date && kept.time) {
    setNight(kept.date, kept.time);
    Object.assign(scene, { az: kept.az ?? 180, alt: kept.alt ?? 30, fov: kept.fov ?? 75 });
    choose(kept.selected ?? null);
  } else {
    goTonight();
    // First look towards the brightest thing that is up.
    const up = list.filter((t) => t.best).sort((a, b) => a.mag - b.mag).map((t) => things.find((x) => x.id === t.body)!).map((t) => seen(t.at(scene.time, scene.place), scene.time, scene.place)).find((s) => s.alt > 6);
    if (up) scene.az = up.az;
    paint();
  }
  calendar();
  document.fonts.ready.then(paint);
}
hot?.snapshot?.(() => ({ date: shown.date, time: scene.time, az: scene.az, alt: scene.alt, fov: scene.fov, selected: scene.selected }));
if (hot?.ready) hot.ready((d) => start(d)); else start(hot?.data);
