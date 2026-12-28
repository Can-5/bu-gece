// Opens the built page in a real browser and uses it. Usage: node tests/ui.mjs [folder for pictures]
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const page = new URL("../dist/index.html", import.meta.url).href;
const out = process.argv[2];
const browser = await chromium.launch();
let failed = 0;

async function check(name, now, run, options = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, timezoneId: "Europe/Istanbul", locale: "tr-TR", reducedMotion: "reduce", ...options });
  const p = await context.newPage(), errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  p.on("request", (r) => /^https?:/.test(r.url()) && errors.push(`network: ${r.url()}`));
  p.setDefaultTimeout(6000);
  try {
    await p.clock.setFixedTime(new Date(now));
    await p.goto(page);
    await run(p);
    assert.deepEqual(errors, []);
    console.log("ok   ", name);
  } catch (e) {
    failed++;
    console.log("FAIL ", name, "\n", e.message, errors);
  }
  if (out) await p.screenshot({ path: `${out}/${name.replaceAll(" ", "-")}.png` });
  await context.close();
}
const text = (p, id) => p.locator(id).innerText();
const evening = "2026-12-28T21:30:00+03:00";

await Promise.all([
  check("opens on tonight", evening, async (p) => {
    assert.equal(await text(p, "#place"), "İstanbul");
    assert.equal(await text(p, "#date-text"), "28 Aralık Pazartesi");
    assert.equal(await text(p, "#clock"), "21.30");
    assert.match(await text(p, "#finding"), /^Jüpiter 22\.\d\d’\S+ sonra gökyüzünde$/);
    assert.match(await text(p, "#moonline"), /Ay 23\.12’de doğuyor/);
    assert.match(await text(p, "#rows"), /23\.12’de doğuyor/);
    assert.ok(await p.locator("#now").isDisabled());
    await p.locator("#events li").first().waitFor();
    assert.match(await text(p, "#events"), /3 Ocak\s+Quadrantid/);
  }),
  check("time moves by slider, chart and play", evening, async (p) => {
    await p.locator("#time").focus();
    await p.keyboard.press("ArrowRight");
    assert.equal(await text(p, "#clock"), "21.31");
    assert.equal(await text(p, "#now"), "Şimdi");
    await p.locator("#now").click();
    assert.equal(await text(p, "#clock"), "21.30");
    const box = await p.locator("#rows .track").nth(1).boundingBox();
    await p.mouse.click(box.x + box.width - 2, box.y + 10);
    assert.match(await text(p, "#clock"), /^09\.0/);
    await p.locator("#play").click();
    assert.equal(await text(p, "#play"), "Durdur");
    await p.waitForTimeout(400);
    await p.locator("#play").click();
    assert.match(await text(p, "#clock"), /^17\./);
  }),
  check("place, date and settings are kept", evening, async (p) => {
    await p.locator("#place").click();
    await p.locator("#place-find").fill("igdir");
    await p.keyboard.press("Enter");
    assert.equal(await text(p, "#place"), "Iğdır");
    await p.locator("#place").click();
    await p.locator("#place-find").fill("xqxq");
    await p.getByText("Bulunamadı").waitFor();
    await p.keyboard.press("Escape");
    assert.ok(await p.locator("#place-panel").isHidden());
    await p.locator("#after").click();
    assert.equal(await text(p, "#date-text"), "29 Aralık Salı");
    await p.locator("#date").fill("2027-08-12");
    assert.equal(await text(p, "#date-text"), "12 Ağustos Perşembe");
    await p.locator("#events li").nth(3).waitFor();
    const city = await text(p, "#events");
    await p.locator("#dark").selectOption("6.3");
    assert.notEqual(await text(p, "#events"), city);
    await p.getByText("Kırmızı ışık").click();
    assert.ok(await p.locator("#redlight").isVisible());
    await p.reload();
    assert.equal(await text(p, "#place"), "Iğdır");
    assert.equal(await p.locator("#dark").inputValue(), "6.3");
    assert.ok(await p.locator("#red").isChecked());
  }),
  check("finding and choosing things", evening, async (p) => {
    await p.locator("#find").click();
    await p.locator("#find-find").fill("sirius");
    await p.keyboard.press("Enter");
    assert.match(await text(p, "#card"), /Akyıldız \(Sirius\)[\s\S]*Büyük Köpek takımyıldızında/);
    await p.getByRole("button", { name: "Kapat" }).click();
    assert.ok(await p.locator("#card").isHidden());
    await p.locator("#rows button", { hasText: "Satürn" }).click();
    assert.match(await text(p, "#card"), /Satürn[\s\S]*Balina takımyıldızında[\s\S]*dakikada geliyor/);
    // The planet is now in the middle: clear the choice, then click it in the picture.
    await p.waitForTimeout(150);
    await p.getByRole("button", { name: "Kapat" }).click();
    const spots = [];
    const box = await p.locator("#view").boundingBox();
    for (let y = 200; y < 600 && !spots.length; y += 12) for (let x = 560; x < 720; x += 12) {
      await p.mouse.move(box.x + x, box.y + y);
      if (await p.locator("#view").evaluate((c) => c.style.cursor) === "pointer") { spots.push([x, y]); break; }
    }
    assert.ok(spots.length);
    await p.mouse.click(box.x + spots[0][0], box.y + spots[0][1]);
    assert.ok(await p.locator("#card").isVisible());
  }),
  check("events lead to their night", evening, async (p) => {
    await p.locator("#events button", { hasText: "Güneş tutulması" }).click();
    assert.equal(await text(p, "#date-text"), "2 Ağustos Pazartesi");
    assert.match(await text(p, "#clock"), /^12\./);
    assert.match(await text(p, "#card"), /asla doğrudan bakma/);
    await p.locator("#events button", { hasText: "Perseid" }).click();
    assert.equal(await text(p, "#date-text"), "12 Ağustos Perşembe");
    await p.locator("#now").click();
    assert.equal(await text(p, "#clock"), "21.30");
  }),
  check("large view, keys and dragging", "2027-07-06T23:30:00+03:00", async (p) => {
    await p.locator("#dark").selectOption("6.3");
    await p.locator("#full").click();
    const picture = () => p.locator("#view").evaluate((c) => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(c.toDataURL())))));
    let old = await picture();
    const changed = async (what) => { const next = await picture(); assert.notEqual(next, old, what); old = next; };
    await p.locator("#view").focus();
    await p.keyboard.press("ArrowRight"); await changed("arrow");
    await p.keyboard.press("+"); await changed("plus");
    await p.mouse.move(600, 300); await p.mouse.down(); await p.mouse.move(700, 340, { steps: 4 }); await p.mouse.up(); await changed("drag");
    await p.mouse.wheel(0, 300); await changed("wheel");
    await p.locator("#out").click(); await changed("button");
    const ms = await p.evaluate(async () => {
      document.querySelector("#play").click();
      const times = [];
      let last = performance.now();
      for (let i = 0; i < 60; i++) { const t = await new Promise(requestAnimationFrame); times.push(t - last); last = t; }
      document.querySelector("#play").click();
      return times.sort((a, b) => a - b)[30];
    });
    console.log(`       middle frame while playing: ${ms.toFixed(1)} ms`);
    await p.keyboard.press("Escape");
    assert.ok(await p.locator("h1").isVisible());
  }, { reducedMotion: "no-preference" }),
  check("polar day and broken storage", "2027-06-21T21:30:00+02:00", async (p) => {
    await p.evaluate(() => localStorage.setItem("bu-gece", "{broken"));
    await p.reload();
    assert.match(await text(p, "#place"), /Oslo, Norveç/);
    await p.locator("#place").click();
    await p.locator("#place-find").fill("Murmansk");
    await p.keyboard.press("Enter");
    assert.equal(await text(p, "#finding"), "Bu gece Güneş batmıyor");
  }, { timezoneId: "Europe/Oslo" }),
  ...[360, 700, 768, 1920].map((width) => check(`fits ${width}`, evening, async (p) => {
    await p.locator("#events li").first().waitFor();
    await p.evaluate(() => document.fonts.ready);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width);
    const small = await p.evaluate(() => [...document.querySelectorAll("button, select")].filter((b) => b.offsetParent && (b.offsetHeight < 44 || b.offsetWidth < 22)).map((b) => b.textContent));
    assert.deepEqual(small, []);
    for (const id of ["#place", "#find"]) {
      await p.locator(id).click();
      const box = await p.locator(`${id}-panel`).boundingBox();
      assert.ok(box.x >= 0 && box.x + box.width <= width, `${id} ${JSON.stringify(box)}`);
      await p.keyboard.press("Escape");
    }
  }, { viewport: { width, height: 800 }, hasTouch: width < 800 })),
]);
await browser.close();
process.exit(failed ? 1 : 0);
