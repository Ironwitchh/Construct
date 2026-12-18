// Run: node test.js
const assert = require("assert");
const fs = require("fs");
eval(fs.readFileSync(__dirname + "/prices.js", "utf8") + ";global.PRICE_SETS=PRICE_SETS");
const E = require("./engine.js");
const fmt = n => Math.round(n).toLocaleString("en-US");
for (const p of [
  { width: 6, length: 10, floors: 1, floorHeight: 3.5, bedrooms: 2, bathrooms: 1, roof: "gable", quality: "standard" },
  { width: 8, length: 12, floors: 2, floorHeight: 3.5, bedrooms: 4, bathrooms: 3, roof: "hip", quality: "premium" },
  { width: 7, length: 9, floors: 3, floorHeight: 3.2, bedrooms: 5, bathrooms: 3, roof: "flat", quality: "basic" },
]) {
  const est = E.estimate(p, PRICE_SETS.ID);
  const sch = E.schedule(est), sc = E.sCurve(sch);
  est.floors.forEach(f => {
    const a = f.rooms.reduce((s, r) => s + r.w * r.d, 0);
    assert(Math.abs(a - p.width * p.length) < 1e-6, "rooms fill floor");
  });
  assert.equal(est.floors.length, p.floors);
  assert(est.rows.every(r => r.total >= 0 && Number.isFinite(r.total)));
  for (let i = 1; i < sc.length; i++) assert(sc[i] >= sc[i - 1] - 1e-9, "S-curve monotonic");
  assert.equal(sc.at(-1), 100);
  const w = sch.tasks.reduce((s, t) => s + t.weight, 0); assert(Math.abs(w - 1) < 1e-9, "weights sum 1");
  const k = E.kpis(est, sch, Object.fromEntries(sch.tasks.map(t => [t.name, 50])), "2026-01-01", new Date("2026-02-01"));
  console.log(`${p.width}x${p.length} ${p.floors}F: area ${est.area} m², total IDR ${fmt(est.total)} (${fmt(est.perM2)}/m²), ${sch.days} days, rooms/floor ${est.floors.map(f => f.rooms.length)}, KPI planned ${k.planned.toFixed(1)}% actual ${k.actual.toFixed(1)}% → ${k.status}`);
}
console.log("All tests passed ✅");

// Export checks
{
  const p = { name: "Test & House", width: 8, length: 12, floors: 2, floorHeight: 3.5, bedrooms: 4, bathrooms: 3, roof: "gable", quality: "standard", start: "2027-01-04" };
  const sch = E.schedule(E.estimate(p, PRICE_SETS.ID));
  const xml = E.toMSPDI(sch, p, { Preparation: 100 });
  fs.writeFileSync("/tmp/construct-test.xml", xml);
  assert(xml.includes("Test &amp; House") && (xml.match(/<Task>/g) || []).length === sch.tasks.length + 1);
  const xer = E.toXER(sch, p, { Preparation: 100 });
  fs.writeFileSync("/tmp/construct-test.xer", xer);
  assert(xer.startsWith("ERMHDR") && xer.trim().endsWith("%E"));
  for (const t of ["CALENDAR", "PROJECT", "PROJWBS", "TASK", "TASKPRED"]) assert(xer.includes(`%T\t${t}\n`), t);
  // every %R row has the same number of columns as its %F
  let f = 0; for (const l of xer.split("\n")) { if (l.startsWith("%F")) f = l.split("\t").length; if (l.startsWith("%R")) assert.equal(l.split("\t").length, f, l); }
  // links: lagged tasks reproduce the app's start dates
  for (const l of E.links(sch)) assert.equal(l.type === "FS" ? l.pred.end : l.pred.start + l.lagDays, l.task.start, l.task.name);
  console.log(`Exports OK: MSPDI ${xml.length} bytes, XER ${xer.length} bytes, ${E.links(sch).length} links`);
}

// Edited layouts flow into quantities
{
  const p = { width: 6, length: 10, floors: 1, floorHeight: 3.5, bedrooms: 2, bathrooms: 1, roof: "gable", quality: "standard" };
  const base = E.estimate(p, PRICE_SETS.ID);
  const gen = E.plan(p)[0];
  assert(Math.abs(E.internalWalls(gen.rooms, 6, 10) - gen.internalWalls) < 1e-6, "internal wall formula matches generator");
  const edited = { ...p, layouts: [[...gen.rooms, { name: "Bathroom 2", type: "Bathroom", x: 0, y: 0, w: 2, d: 2 }]] };
  const e2 = E.estimate(edited, PRICE_SETS.ID);
  assert(e2.total > base.total, "adding a bathroom raises cost");
  assert.equal(e2.rows.find(r => r.key === "bathroom_plumbing").qty, 2);
  console.log("Layout edits OK");
}

// Openings: auto-generated, editable, counted in the BoQ
{
  const p = { width: 8, length: 12, floors: 2, floorHeight: 3.5, bedrooms: 3, bathrooms: 2, roof: "gable", quality: "standard" };
  const fl = E.plan(p);
  const ops = fl[0].openings;
  assert(ops.some(o => o.kind === "door" && o.main && o.y === 0), "front door on the street side");
  for (const f of fl) for (const o of f.openings) assert(o.x >= 0 && o.x <= 8 && o.y >= 0 && o.y <= 12, "opening inside plot");
  const est = E.estimate(p, PRICE_SETS.ID);
  const nDoors = fl.flatMap(f => f.openings).filter(o => o.kind === "door").length;
  assert.equal(est.rows.find(r => r.key === "door").qty, nDoors);
  const custom = { ...p, openings: [[...ops, { kind: "window", dir: "v", x: 0, y: 6, w: 1.2, h: 1.2, sill: 0.9 }]] };
  assert.equal(E.estimate(custom, PRICE_SETS.ID).rows.find(r => r.key === "window").qty, est.rows.find(r => r.key === "window").qty + 1);
  console.log(`Openings OK: ${nDoors} doors, ${est.rows.find(r => r.key === "window").qty} windows`);
}

// Overlapping openings are detected
{
  const ops = [{ kind: "window", dir: "h", x: 2, y: 0, w: 1.5 }, { kind: "window", dir: "h", x: 2.5, y: 0, w: 1.2 },
               { kind: "door", dir: "h", x: 6, y: 0, w: 1 }, { kind: "window", dir: "v", x: 0, y: 2, w: 1.5 }];
  const c = E.openingClashes(ops);
  assert(c.has(0) && c.has(1) && !c.has(2) && !c.has(3) && c.size === 2);
  const p = { width: 8, length: 12, floors: 2, floorHeight: 3.5, bedrooms: 3, bathrooms: 2, roof: "gable", quality: "standard" };
  E.plan(p).forEach(f => assert.equal(E.openingClashes(f.openings).size, 0, "auto layout has no clashes"));
  console.log("Clash detection OK");
}

// Per-floor settings
{
  const p = { width: 8, length: 12, floors: 2, floorHeight: 3.5, bedrooms: 3, bathrooms: 2, roof: "gable", quality: "standard" };
  const def = E.defaultFloorCfg(p);
  assert.deepEqual(def.map(c => c.bedrooms + c.bathrooms), [2, 3]);
  const tall = E.estimate({ ...p, floorCfg: [{ height: 4.5, bedrooms: 1, bathrooms: 1 }, { height: 3.2, bedrooms: 3, bathrooms: 2 }] }, PRICE_SETS.ID);
  const fl = E.plan({ ...p, floorCfg: [{ height: 4.5, bedrooms: 1, bathrooms: 1 }, { height: 3.2, bedrooms: 3, bathrooms: 2 }] });
  assert.equal(fl[0].height, 4.5); assert.equal(fl[1].height, 3.2);
  assert.equal(fl[1].rooms.filter(r => /bedroom/i.test(r.name)).length, 3);
  assert.equal(tall.rows.find(r => r.key === "bathroom_plumbing").qty, 3);
  console.log("Per-floor settings OK");
}
