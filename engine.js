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
  // Per-floor settings: bedrooms & bathrooms chosen for each level.
  if (Array.isArray(p.floorCfg) && p.floorCfg.length === F) {
    let master = false;
    floors.forEach((f, i) => {
      const c = p.floorCfg[i] || {};
      if (i === 0) f.push("Living", "Kitchen", "Dining");
      else f.push("Family room");
      if (F > 1) f.push("Stairs");
      for (let b = 0; b < (c.bedrooms | 0); b++) { f.push(!master && (i > 0 || F === 1) ? "Master bedroom" : "Bedroom"); if (i > 0 || F === 1) master = true; }
      for (let b = 0; b < (c.bathrooms | 0); b++) f.push("Bathroom");
    });
    return floors;
  }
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

/** Internal wall length from any room set: shared edges counted once, exterior excluded. */
function internalWalls(rooms, W, L) {
  const per = rooms.reduce((s, r) => s + 2 * (r.w + r.d), 0);
  return Math.max(0, (per - 2 * (W + L)) / 2);
}

/** Which building edges a room touches. */
function roomExterior(r, W, L, e = 0.05) {
  const out = [];
  if (r.y < e) out.push("front"); if (r.y + r.d > L - e) out.push("back");
  if (r.x < e) out.push("left"); if (r.x + r.w > W - e) out.push("right");
  return out;
}

/**
 * Default doors & windows for a floor. An opening sits on a wall:
 *   dir "h" = wall runs along x (centre at x, wall line at y); dir "v" = wall runs along y.
 *   w = width, h = height, sill = height above floor (m). Doors may have flip (swing side).
 */
function autoOpenings(rooms, W, L, level = 1) {
  const ops = [];
  rooms.forEach(r => {
    const t = r.type || r.name;
    if (t === "Stairs") return;
    roomExterior(r, W, L).forEach(edge => {
      const horiz = edge === "front" || edge === "back", len = horiz ? r.w : r.d;
      if (len < 1.2) return;
      const at = horiz ? { dir: "h", x: r.x + r.w / 2, y: edge === "front" ? 0 : L } : { dir: "v", y: r.y + r.d / 2, x: edge === "left" ? 0 : W };
      if (edge === "front" && t === "Living" && level === 1) {
        ops.push({ kind: "door", main: true, ...at, x: r.x + Math.min(r.w / 2, 1.2), w: 1.0, h: 2.2, sill: 0 });
        if (r.w > 3) ops.push({ kind: "window", ...at, x: r.x + r.w - Math.min(1.4, r.w / 4), w: Math.min(1.5, r.w / 3), h: 1.2, sill: 0.9 });
        return;
      }
      const bath = t === "Bathroom";
      ops.push({ kind: "window", ...at, w: Math.min(bath ? 0.6 : 1.5, len * 0.5), h: bath ? 0.5 : 1.2, sill: bath ? 1.6 : 0.9 });
    });
    // interior door on the edge facing the floor centre
    const ext = roomExterior(r, W, L), cands = ["front", "back", "left", "right"].filter(e => !ext.includes(e));
    if (!cands.length) return;
    const c = { x: W / 2, y: L / 2 }, rc = { x: r.x + r.w / 2, y: r.y + r.d / 2 };
    const score = e => ({ front: rc.y - c.y, back: c.y - rc.y, left: rc.x - c.x, right: c.x - rc.x }[e]);
    const edge = cands.sort((a, b) => score(b) - score(a))[0];
    const horiz = edge === "front" || edge === "back", len = horiz ? r.w : r.d;
    if (len < 1) return;
    const w = Math.min(0.8, len * 0.6);
    ops.push(horiz
      ? { kind: "door", dir: "h", x: r.x + Math.min(0.9, r.w / 2), y: edge === "front" ? r.y : r.y + r.d, w, h: 2.1, sill: 0, flip: edge === "back" }
      : { kind: "door", dir: "v", y: r.y + Math.min(0.9, r.d / 2), x: edge === "left" ? r.x : r.x + r.w, w, h: 2.1, sill: 0, flip: edge === "right" });
  });
  return ops.map(o => ({ ...o, x: Math.round(o.x * 100) / 100, y: Math.round(o.y * 100) / 100, w: Math.round(o.w * 100) / 100 }));
}

/** Indices of doors/windows that overlap another one on the same wall line. */
function openingClashes(ops, gap = 0.05) {
  const bad = new Set();
  for (let i = 0; i < ops.length; i++) for (let j = i + 1; j < ops.length; j++) {
    const a = ops[i], b = ops[j];
    if (a.dir !== b.dir) continue;
    const line = a.dir === "h" ? [a.y, b.y] : [a.x, b.x], pos = a.dir === "h" ? [a.x, b.x] : [a.y, b.y];
    if (Math.abs(line[0] - line[1]) > 0.05) continue;
    if (Math.abs(pos[0] - pos[1]) < (a.w + b.w) / 2 + gap) { bad.add(i); bad.add(j); }
  }
  return bad;
}

/** Height of floor i (per-floor setting, else the global floor height). */
function floorHeight(p, i) {
  const c = Array.isArray(p.floorCfg) && p.floorCfg[i];
  return +(c && c.height) || +p.floorHeight || 3.5;
}

/** Default per-floor settings that reproduce the automatic room split. */
function defaultFloorCfg(p) {
  return roomProgram({ ...p, floorCfg: null }).map(rooms => ({
    height: +p.floorHeight || 3.5,
    bedrooms: rooms.filter(r => r === "Bedroom" || r === "Master bedroom").length,
    bathrooms: rooms.filter(r => r === "Bathroom").length,
  }));
}

/** Generated plan, or the user's edited layout (p.layouts[i]) when present. */
function plan(p) {
  const gen = roomProgram(p).map((rooms, i) => ({ level: i + 1, ...layoutFloor(rooms, p.width, p.length) }));
  gen.forEach(r => r.rooms.forEach(x => x.type = x.name));
  const floors = !p.layouts ? gen : gen.map((f, i) => {
    const custom = p.layouts[i];
    if (!custom || !custom.length) return f;
    const rooms = custom.map(r => ({ ...r }));
    return { level: f.level, rooms, internalWalls: internalWalls(rooms, p.width, p.length), custom: true };
  });
  floors.forEach((f, i) => {
    f.height = floorHeight(p, i);
    const own = p.openings && p.openings[i];
    f.openings = own && own.length ? own.map(o => ({ ...o })) : autoOpenings(f.rooms, p.width, p.length, f.level);
    f.customOpenings = !!(own && own.length);
  });
  return floors;
}

/** Bill of quantities with prices → RAB. */
function estimate(p, set, overrides = {}) {
  const W = +p.width, L = +p.length, F = Math.max(1, p.floors | 0), H = +p.floorHeight || 3.5;
  const fl = plan(p);
  const A1 = W * L, A = A1 * F, P = 2 * (W + L);
  const roomsAll = fl.flatMap(f => f.rooms);
  const ty = r => r.type || r.name;
  const ops = fl.flatMap(f => f.openings);
  const doors = ops.filter(o => o.kind === "door").length;
  const windows = ops.filter(o => o.kind === "window").length;
  const baths = roomsAll.filter(r => ty(r) === "Bathroom").length;
  const openings = ops.reduce((s, o) => s + o.w * o.h, 0);
  const fLen = P + fl[0].internalWalls;
  const wallLen = fl.reduce((s, f) => s + P + f.internalWalls, 0);
  const wallArea = fl.reduce((s, f) => s + (P + f.internalWalls) * f.height, 0);
  const sumH = fl.reduce((s, f) => s + f.height, 0);
  const cols = Math.ceil(P / 3.5) + Math.ceil(fl[0].internalWalls / 3.5 / 2);
  const colSize = F > 1 ? 0.25 : 0.15;
  const wall = Math.max(0, wallArea - openings);
  const ov = p.overhang ?? 0.6, pitch = (p.pitch ?? 30) * Math.PI / 180;
  const roofPlan = (W + 2 * ov) * (L + 2 * ov);
  const roofArea = p.roof === "flat" ? A1 : roofPlan / Math.cos(pitch);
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
    ["Structure", "column", "Columns", cols * colSize * colSize * sumH, "m³"],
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


// ---------- Exports: MS Project (MSPDI XML) & Primavera P6 (XER) ----------
// Construct schedules in calendar days, so tasks are exported on a 7-day / 8-hour calendar
// (MSPDI: elapsed days) to keep dates identical to the app.
const TASK_PRED = Object.fromEntries(TASKS.map(([g, , pred, lag]) => [g, [pred, lag]]));

function links(sch) {
  // Returns [{task, pred, type:'FS'|'SS', lagDays}]
  const idx = Object.fromEntries(sch.tasks.map(t => [t.name, t]));
  return sch.tasks.flatMap(t => {
    const [pred, lag] = TASK_PRED[t.name] || [];
    const p = pred && idx[pred];
    if (!p) return [];
    return lag >= 1 ? [{ task: t, pred: p, type: "FS", lagDays: 0 }]
                    : [{ task: t, pred: p, type: "SS", lagDays: t.start - p.start }];
  });
}

const xmlEsc = s => String(s).replace(/[<>&"']/g, c => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" }[c]));
const isoDay = (start, d, hh) => { const x = new Date(start + "T00:00:00Z"); x.setUTCDate(x.getUTCDate() + d); return x.toISOString().slice(0, 10) + hh; };

function toMSPDI(sch, proj, pct = {}) {
  const name = xmlEsc(proj.name || "Construct project");
  const uid = Object.fromEntries(sch.tasks.map((t, i) => [t.name, i + 1]));
  const L = links(sch);
  const tasks = sch.tasks.map((t, i) => `
    <Task>
      <UID>${i + 1}</UID><ID>${i + 1}</ID><Name>${xmlEsc(t.name)}</Name><Type>1</Type>
      <OutlineNumber>${i + 1}</OutlineNumber><OutlineLevel>1</OutlineLevel>
      <Start>${isoDay(proj.start, t.start, "T08:00:00")}</Start><Finish>${isoDay(proj.start, t.end - 1, "T17:00:00")}</Finish>
      <Duration>PT${t.dur * 24}H0M0S</Duration><DurationFormat>8</DurationFormat>
      <PercentComplete>${Math.round(pct[t.name] || 0)}</PercentComplete>
      <Notes>Budget weight ${(t.weight * 100).toFixed(2)}% · cost ${Math.round(t.cost)}</Notes>${
      L.filter(l => l.task === t).map(l => `
      <PredecessorLink><PredecessorUID>${uid[l.pred.name]}</PredecessorUID><Type>${l.type === "FS" ? 1 : 3}</Type><CrossProject>0</CrossProject><LinkLag>${l.lagDays * 1440 * 10}</LinkLag><LagFormat>8</LagFormat></PredecessorLink>`).join("")}
    </Task>`).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Project xmlns="http://schemas.microsoft.com/project">
  <Name>${name}.xml</Name><Title>${name}</Title>
  <ScheduleFromStart>1</ScheduleFromStart><StartDate>${proj.start}T08:00:00</StartDate>
  <MinutesPerDay>480</MinutesPerDay><MinutesPerWeek>3360</MinutesPerWeek><DaysPerMonth>30</DaysPerMonth>
  <Tasks>
    <Task><UID>0</UID><ID>0</ID><Name>${name}</Name><Type>1</Type><OutlineNumber>0</OutlineNumber><OutlineLevel>0</OutlineLevel><Summary>1</Summary></Task>${tasks}
  </Tasks>
</Project>
`;
}

function toXER(sch, proj, pct = {}, currency = "IDR") {
  const T = (name, fields, rows) => `%T\t${name}\n%F\t${fields.join("\t")}\n` + rows.map(r => `%R\t${r.join("\t")}\n`).join("");
  const dt = (d, h) => isoDay(proj.start, d, ` ${h}`);
  const today = new Date().toISOString().slice(0, 10) + " 00:00";
  const code = (proj.name || "CONSTRUCT").replace(/[^A-Za-z0-9]/g, "").slice(0, 20).toUpperCase() || "CONSTRUCT";
  const day = n => `(0||${n}()((0||0(s|08:00|f|16:00)())))`;
  const clndr = `(0||CalendarData()((0||DaysOfWeek()(${[1, 2, 3, 4, 5, 6, 7].map(day).join("")}))(0||VIEW(ShowTotal|Y)())(0||Exceptions()())))`;
  const L = links(sch);
  return [
    `ERMHDR\t19.12\t${today.slice(0, 10)}\tProject\tconstruct\tconstruct\tdbxDatabaseNoName\tProject Management\t${currency}\n`,
    T("CALENDAR", ["clndr_id", "default_flag", "clndr_name", "proj_id", "base_clndr_id", "last_chng_date", "clndr_type", "day_hr_cnt", "week_hr_cnt", "month_hr_cnt", "year_hr_cnt", "rsrc_private", "clndr_data"],
      [[1, "Y", "Construct 7-day", "", "", today, "CA_Base", 8, 56, 240, 2920, "N", clndr]]),
    T("PROJECT", ["proj_id", "proj_short_name", "clndr_id", "plan_start_date", "plan_end_date", "scd_end_date", "last_recalc_date", "def_duration_type", "def_task_type", "def_complete_pct_type", "task_code_base", "task_code_step", "task_code_prefix"],
      [[1, code, 1, dt(0, "08:00"), dt(sch.days - 1, "16:00"), dt(sch.days - 1, "16:00"), dt(0, "08:00"), "DT_FixedDUR2", "TT_Task", "CP_Phys", 1000, 10, "A"]]),
    T("PROJWBS", ["wbs_id", "proj_id", "obs_id", "seq_num", "proj_node_flag", "status_code", "wbs_short_name", "wbs_name", "parent_wbs_id"],
      [[1, 1, "", 0, "Y", "WS_Open", code, proj.name || "Construct project", ""]]),
    T("TASK", ["task_id", "proj_id", "wbs_id", "clndr_id", "phys_complete_pct", "complete_pct_type", "task_type", "duration_type", "status_code", "task_code", "task_name", "target_drtn_hr_cnt", "remain_drtn_hr_cnt", "target_start_date", "target_end_date", "early_start_date", "early_end_date"],
      sch.tasks.map((t, i) => {
        const p = pct[t.name] || 0;
        return [i + 1, 1, 1, 1, p, "CP_Phys", "TT_Task", "DT_FixedDUR2", p >= 100 ? "TK_Complete" : p > 0 ? "TK_Active" : "TK_NotStart",
          `A${1000 + i * 10}`, t.name, t.dur * 8, Math.round(t.dur * 8 * (1 - p / 100)),
          dt(t.start, "08:00"), dt(t.end - 1, "16:00"), dt(t.start, "08:00"), dt(t.end - 1, "16:00")];
      })),
    T("TASKPRED", ["task_pred_id", "task_id", "pred_task_id", "proj_id", "pred_proj_id", "pred_type", "lag_hr_cnt"],
      L.map((l, i) => [i + 1, sch.tasks.indexOf(l.task) + 1, sch.tasks.indexOf(l.pred) + 1, 1, 1, l.type === "FS" ? "PR_FS" : "PR_SS", l.lagDays * 8])),
    "%E\n",
  ].join("");
}

if (typeof module !== "undefined") module.exports = { floorHeight, defaultFloorCfg, openingClashes, autoOpenings, roomExterior, ROOM_SIZES, internalWalls, plan, estimate, schedule, sCurve, plannedAt, actualPct, kpis, roomProgram, toMSPDI, toXER, links };
