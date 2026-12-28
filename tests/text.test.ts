import assert from "node:assert/strict";
import { test } from "node:test";
import { atClock, fromClock, height, ofIt, place, toClock } from "../src/text.ts";

const t = (h: number, m: number) => Date.UTC(2027, 0, 1, h, m);

test("clock times take the ending of the number said last", () => {
  const at = ["00.00’da", "01.00’de", "03.00’te", "20.00’de", "22.10’da", "22.20’de", "22.30’da", "22.40’ta", "22.50’de", "06.06’da", "07.09’da", "05.05’te"];
  for (const want of at) assert.equal(atClock(t(Number(want.slice(0, 2)), Number(want.slice(3, 5))), "UTC"), want);
  const to = ["00.00’a", "02.00’ye", "06.00’ya", "22.10’a", "22.20’ye", "22.40’a", "22.50’ye", "22.03’e"];
  for (const want of to) assert.equal(toClock(t(Number(want.slice(0, 2)), Number(want.slice(3, 5))), "UTC"), want);
  assert.equal(fromClock(t(22, 13), "UTC"), "22.13’ten");
  for (const [n, want] of [[38, "i"], [59, "u"], [60, "ı"], [70, "i"], [100, "ü"], [32, "si"], [20, "si"], [90, "ı"]] as const) assert.equal(ofIt(n), want);
});

test("directions and heights", () => {
  const names = ["kuzeyde", "kuzeydoğuda", "doğuda", "güneydoğuda", "güneyde", "güneybatıda", "batıda", "kuzeybatıda", "kuzeyde"];
  names.forEach((n, i) => assert.equal(place({ az: i * 45, alt: 31 }), `${n}, ufuktan üç yumruk yukarıda`));
  for (let alt = 0; alt <= 90; alt++) assert.doesNotMatch(height(alt), /undefined| {2}/);
});
