// Construct engine — pure functions: plan, quantities (BoQ/RAB), schedule, S-curve, progress.
// No DOM here, so it can be tested with Node: `node test.js`.

const ROOM_SIZES = { Living: 18, Dining: 10, Kitchen: 9, Bedroom: 12, "Master bedroom": 15, Bathroom: 4.5,
  "Family room": 14, Stairs: 6, Laundry: 4 };
const ZONE = { Living: 0, "Master bedroom": 0, Bedroom: 1, "Family room": 1, Stairs: 1, Dining: 1,
  Kitchen: 2, Bathroom: 2, Laundry: 2 };

/** Decide which rooms go on which floor. */
function roomProgram(p) {
  const F = Math.max(1, Math.min(4, p.floors | 0));
  const floors = Array.from({ length: F }, () => []);
  const g = floors[0];
  g.push("Living", "Kitchen", "Bathroom");
  if (F === 1) {
    g.push("Dining");
    for (let i = 0; i < p.bedrooms; i++) g.push(i === 0 ? "Master bedroom" : "Bedroom");
    for (let i = 1; i < p.bathrooms; i++) g.push("Bathroom");
  } else {
    g.push("Dining", "Stairs");
    let beds = p.bedrooms, baths = p.bathrooms - 1;
    if (beds >= 3) { g.push("Bedroom"); beds--; }
    for (let f = 1; f < F; f++) floors[f].push("Stairs", "Family room");
    for (let i = 0; beds > 0; i++, beds--) floors[1 + (i % (F - 1))].push(i === 0 ? "Master bedroom" : "Bedroom");
    for (let i = 0; baths > 0; i++, baths--) floors[1 + (i % (F - 1))].push("Bathroom");
  }
  return floors;
}

/** Lay rooms out in 3 bands (front / middle / back), widths proportional to target area. */
function layoutFloor(rooms, W, L) {
  const rows = [[], [], []];
  rooms.forEach(r => rows[ZONE[r] ?? 1].push(r));
  const used = rows.filter(r => r.length);
  const area = r => r.reduce((s, x) => s + ROOM_SIZES[x], 0);
  const total = used.reduce((s, r) => s + area(r), 0);
  const out = []; let y = 0, internal = 0;
  used.forEach((row, ri) => {
    const d = L * area(row) / total; let x = 0;
    row.forEach((name, i) => {
      const w = W * ROOM_SIZES[name] / area(row);
      out.push({ name, x, y, w, d });
      x += w; if (i > 0) internal += d;
    });
    if (ri > 0) internal += W;
    y += d;
  });
  return { rooms: out, internalWalls: internal };
}

function plan(p) {
  return roomProgram(p).map((rooms, i) => ({ level: i + 1, ...layoutFloor(rooms, p.width, p.length) }));
}

/** Bill of quantities with prices → RAB. */
function estimate(p, set, overrides = {}) {
  const W = +p.width, L = +p.length, F = Math.max(1, p.floors | 0), H = +p.floorHeight || 3.5;
  const fl = plan(p);
  const A1 = W * L, A = A1 * F, P = 2 * (W + L);
  const roomsAll = fl.flatMap(f => f.rooms);
  const doors = roomsAll.filter(r => r.name !== "Stairs").length + 1;
  const windows = roomsAll.filter(r => !["Stairs", "Bathroom", "Laundry"].includes(r.name)).length + F;
  const baths = roomsAll.filter(r => r.name === "Bathroom").length;
  const openings = doors * 0.9 * 2.1 + windows * 1.5;
  const fLen = P + fl[0].internalWalls;
  const wallLen = fl.reduce((s, f) => s + P + f.internalWalls, 0);
  const cols = Math.ceil(P / 3.5) + Math.ceil(fl[0].internalWalls / 3.5 / 2);
  const colSize = F > 1 ? 0.25 : 0.15;
  const wall = Math.max(0, wallLen * H - openings);
  const roofPlan = (W + 1.2) * (L + 1.2);
  const roofArea = p.roof === "flat" ? A1 : roofPlan / Math.cos(Math.PI / 6);
  const q = (set.quality || {})[p.quality] ?? 1;
  const items = [
    ["Preparation", "site_clearing", "Site clearing", A1 + 20, "m²"],
    ["Preparation", "setting_out", "Setting out (bouwplank)", A1, "m²"],
    ["Foundation", "excavation", "Foundation excavation", fLen * 0.6 * 0.8, "m³"],
    ["Foundation", "sand_bed", "Sand bedding", fLen * 0.6 * 0.05, "m³"],
    ["Foundation", "stone_foundation", "Stone foundation", fLen * 0.315, "m³"],
    ...(F > 1 ? [["Foundation", "footplate", "Footplates", cols * 1.2 * 1.2 * 0.3, "m³"]] : []),
    ["Foundation", "backfill", "Backfill", fLen * 0.6 * 0.8 * 0.35, "m³"],
    ["Structure", "sloof", "Tie beams (sloof)", fLen * 0.15 * 0.2, "m³"],
    ["Structure", "column", "Columns", cols * colSize * colSize * H * F, "m³"],
    ["Structure", "ring_beam", "Ring beams", wallLen * 0.15 * 0.2, "m³"],
    ...(F > 1 ? [["Structure", "slab", "Floor slabs", A1 * (F - 1) * 0.12, "m³"],
                 ["Structure", "stairs", "Concrete stairs", (F - 1) * 1.5, "m³"]] : []),
    ...(p.roof === "flat" ? [["Structure", "slab", "Roof slab", A1 * 0.12, "m³"]] : []),
    ["Walls", "brick_wall", "Brick walls", wall, "m²"],
    ["Plaster", "plaster", "Plaster & skim coat", wall * 2, "m²", 1],
    ["Roof", ...(p.roof === "flat" ? [["waterproofing", "Roof waterproofing", A1, "m²"]] :
      [["roof_frame", "Roof frame (light steel)", roofArea, "m²"], ["roof_cover", "Roof covering", roofArea, "m²", 1]])],
    ["MEP", "electrical_point", "Electrical points", roomsAll.length * 3, "pt"],
    ["MEP", "panel", "Electrical panel", 1, "ls"],
    ["MEP", "bathroom_plumbing", "Bathroom plumbing & fixtures", baths, "unit", 1],
    ["MEP", "kitchen_plumbing", "Kitchen plumbing", 1, "unit", 1],
    ["MEP", "water_supply", "Water supply", 1, "ls"],
    ["MEP", "septic_tank", "Septic tank", 1, "unit"],
    ["Doors & Windows", "door", "Doors", doors, "unit", 1],
    ["Doors & Windows", "window", "Windows", windows, "unit", 1],
    ["Floor & Ceiling", "floor_tile", "Floor tiles", A, "m²", 1],
    ["Floor & Ceiling", "wall_tile", "Bathroom wall tiles", baths * 4 * 2 * 1.8, "m²", 1],
    ["Floor & Ceiling", "ceiling", "Ceiling", A, "m²", 1],
    ["Painting", "paint", "Painting", wall * 2, "m²", 1],
    ["Handover", "cleaning", "Final cleaning", A, "m²"],
  ];
  // Roof row above packs two items; flatten it.
  const flat = [];
  for (const it of items) {
    if (Array.isArray(it[1])) it.slice(1).forEach(s => flat.push([it[0], ...s])); else flat.push(it);
  }
  const rows = flat.map(([group, key, name, qty, unit, finishing]) => {
    const base = overrides[key] ?? set.prices[key] ?? 0;
    const price = overrides[key] != null ? base : Math.round(base * (finishing ? q : 1));
    const qr = Math.round(qty * 100) / 100;
    return { group, key, name, qty: qr, unit, price, total: Math.round(qr * price) };
  });
  const total = rows.reduce((s, r) => s + r.total, 0);
  return { rows, total, area: A, perM2: total / A, footprint: A1, floors: fl };
}

/** Schedule tasks from RAB groups. Durations scale with floor area. */
const TASKS = [
  // group, base days (for 36 m²), predecessor, overlap fraction of predecessor before start
  ["Preparation", 5, null, 0],
  ["Foundation", 14, "Preparation", 1],
  ["Structure", 21, "Foundation", 1],
  ["Walls", 21, "Structure", 0.5],
  ["Roof", 14, "Structure", 1],
  ["MEP", 14, "Walls", 0.5],
  ["Plaster", 21, "Walls", 1],
  ["Doors & Windows", 7, "Plaster", 0.5],
  ["Floor & Ceiling", 14, "Plaster", 1],
  ["Painting", 10, "Floor & Ceiling", 1],
  ["Handover", 3, "Painting", 1],
];

function schedule(est) {
  const s = Math.pow(est.area / 36, 0.6);
  const groupCost = g => est.rows.filter(r => r.group === g).reduce((a, r) => a + r.total, 0);
  const tasks = {};
  for (const [g, base, pred, lag] of TASKS) {
    const cost = groupCost(g); if (!cost) continue;
    const mult = g === "Structure" ? est.floors.length : 1;
    const dur = Math.max(2, Math.round(base * s * mult));
    const p = pred && (tasks[pred] || Object.values(tasks).at(-1));
    const start = p ? p.start + Math.round(p.dur * lag) : 0;
    tasks[g] = { name: g, start, dur, end: start + dur, cost, weight: cost / est.total };
  }
  const list = Object.values(tasks);
  return { tasks: list, days: Math.max(...list.map(t => t.end)) };
}

/** Planned cumulative % per week (S-curve). */
function sCurve(sch) {
  const weeks = Math.ceil(sch.days / 7);
  const out = [];
  for (let w = 1; w <= weeks; w++) {
    const day = w * 7;
    out.push(100 * sch.tasks.reduce((s, t) => s + t.weight * Math.min(1, Math.max(0, (day - t.start) / t.dur)), 0));
  }
  out[out.length - 1] = 100;
  return out;
}

/** Planned % at a given day since start. */
function plannedAt(sch, day) {
  return 100 * sch.tasks.reduce((s, t) => s + t.weight * Math.min(1, Math.max(0, (day - t.start) / t.dur)), 0);
}

/** Overall actual % from per-task % complete. */
function actualPct(sch, pct) {
  return sch.tasks.reduce((s, t) => s + t.weight * (pct[t.name] || 0), 0);
}

/** Dashboard KPIs. */
function kpis(est, sch, pct, startDate, today = new Date()) {
  const day = Math.max(0, Math.floor((today - new Date(startDate)) / 864e5));
  const planned = Math.min(100, plannedAt(sch, day));
  const actual = actualPct(sch, pct);
  const spi = planned > 0 ? actual / planned : 1;
  const dev = actual - planned;
  const forecastDays = spi > 0.05 ? Math.round(sch.days / Math.min(spi, 2)) : null;
  return {
    day, planned, actual, dev, spi,
    earned: est.total * actual / 100,
    status: actual >= 100 ? "Completed" : dev >= 0 ? "Ahead / on track" : dev > -5 ? "Slightly behind" : "Behind schedule",
    forecastDays,
  };
}

if (typeof module !== "undefined") module.exports = { plan, estimate, schedule, sCurve, plannedAt, actualPct, kpis, roomProgram };
