// Blueprint renderer + interactive plan editor (SVG). Plan coordinates are metres,
// x across the plot width, y from the FRONT of the plot (y = 0 is the street side).

const BP = { bg: "#0b3a6f", grid: "#1d5a9a", grid2: "#164a82", line: "#eaf4ff", soft: "#a9cdf5", accent: "#ffd166" };
const EXT_WALL = 0.2, INT_WALL = 0.12, SNAP = 0.1;
const ROOM_TYPES = ["Living", "Dining", "Kitchen", "Master bedroom", "Bedroom", "Bathroom", "Family room", "Stairs", "Laundry",
  "Study", "Prayer room", "Storage", "Garage", "Terrace"];

const r1 = n => Math.round(n * 100) / 100;
const fmtM = n => (Math.round(n * 100) / 100).toString();

function bpDefs(id) {
  return `<defs>
    <pattern id="g1${id}" width="10" height="10" patternUnits="userSpaceOnUse"><path d="M10 0H0V10" fill="none" stroke="${BP.grid2}" stroke-width=".5"/></pattern>
    <pattern id="g2${id}" width="50" height="50" patternUnits="userSpaceOnUse"><rect width="50" height="50" fill="url(#g1${id})"/><path d="M50 0H0V50" fill="none" stroke="${BP.grid}" stroke-width="1"/></pattern>
    <pattern id="hatch${id}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="${BP.soft}" stroke-width="1"/></pattern>
  </defs>`;
}

/** Dimension line between two points along x (horizontal) or y (vertical). */
function dimLine(x1, y1, x2, y2, label, offTextOut = -6) {
  const horiz = Math.abs(y1 - y2) < 1e-6, t = 5;
  const tick = (x, y) => `<line x1="${x - t}" y1="${y + t}" x2="${x + t}" y2="${y - t}" stroke="${BP.line}" stroke-width="1.2"/>`;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const txt = horiz
    ? `<text x="${mx}" y="${my + offTextOut}" fill="${BP.line}" font-size="11" text-anchor="middle">${label}</text>`
    : `<text x="${mx + offTextOut}" y="${my}" fill="${BP.line}" font-size="11" text-anchor="middle" transform="rotate(-90 ${mx + offTextOut} ${my})">${label}</text>`;
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${BP.line}" stroke-width=".8"/>${tick(x1, y1)}${tick(x2, y2)}${txt}`;
}

function titleBlock(x, y, w, project, title, sub) {
  return `<g transform="translate(${x},${y})">
    <rect width="${w}" height="54" fill="none" stroke="${BP.line}" stroke-width="1.2"/>
    <line x1="0" y1="20" x2="${w}" y2="20" stroke="${BP.line}" stroke-width=".8"/>
    <text x="8" y="14" fill="${BP.accent}" font-size="11" font-weight="700" letter-spacing="1">${esc(project).toUpperCase()}</text>
    <text x="8" y="36" fill="${BP.line}" font-size="12" font-weight="700" letter-spacing="1">${title}</text>
    <text x="8" y="49" fill="${BP.soft}" font-size="9">${sub}</text></g>`;
}

function northArrow(x, y) {
  return `<g transform="translate(${x},${y})"><circle r="14" fill="none" stroke="${BP.line}"/>
    <polygon points="0,-12 6,8 0,3 -6,8" fill="${BP.line}"/><text y="-18" fill="${BP.line}" font-size="10" text-anchor="middle">N</text></g>`;
}

/** Edges of a room that lie on the building envelope. */
function exteriorEdges(r, W, L, e = 0.05) { // (kept for plugins)
  const out = [];
  if (r.y < e) out.push("front"); if (r.y + r.d > L - e) out.push("back");
  if (r.x < e) out.push("left"); if (r.x + r.w > W - e) out.push("right");
  return out;
}

/**
 * Floor plan as blueprint SVG.
 * opts: { sel: index of selected room, uid: unique id for defs, project, scale label }
 */
function planSVG(floor, p, opts = {}) {
  const W = +p.width, L = +p.length, PX = 520 / Math.max(W, L), M = 70;
  const X = x => M + x * PX, Y = y => M + (L - y) * PX;           // front at the bottom
  const vw = W * PX + 2 * M, vh = L * PX + 2 * M + 70, id = opts.uid || "p";
  let g = `<rect x="0" y="0" width="${vw}" height="${vh}" fill="${BP.bg}"/><rect x="0" y="0" width="${vw}" height="${vh}" fill="url(#g2${id})" opacity=".55"/>`;
  const rooms = floor.rooms;

  // Room fills (hit areas) and walls
  rooms.forEach((r, i) => {
    const sel = i === opts.sel;
    g += `<rect class="room" data-i="${i}" x="${X(r.x)}" y="${Y(r.y + r.d)}" width="${r.w * PX}" height="${r.d * PX}"
      fill="${sel ? "#ffd16622" : (r.type || r.name) === "Stairs" ? "url(#hatch" + id + ")" : "#ffffff04"}" stroke="${BP.line}" stroke-width="${INT_WALL * PX}"
      style="cursor:${opts.editable ? "move" : "default"}"/>`;
  });
  g += `<rect x="${X(0)}" y="${Y(L)}" width="${W * PX}" height="${L * PX}" fill="none" stroke="${BP.line}" stroke-width="${EXT_WALL * PX}"/>`;

  // Doors & windows from floor.openings (auto-generated or user-edited)
  (floor.openings || []).forEach((o, k) => {
    const ext = o.dir === "h" ? (o.y < 0.05 || o.y > L - 0.05) : (o.x < 0.05 || o.x > W - 0.05);
    const th = (ext ? EXT_WALL : INT_WALL) * PX, ow = o.w * PX, cx = X(o.x), cy = Y(o.y), sel = k === opts.selOpen;
    const clash = opts.clash && opts.clash.has(k), h = o.dir === "h";
    const col = clash ? "#ff6b6b" : sel ? BP.accent : BP.line;
    // gap in the wall
    g += h ? `<rect x="${cx - ow / 2}" y="${cy - th / 2 - 1}" width="${ow}" height="${th + 2}" fill="${BP.bg}"/>`
           : `<rect x="${cx - th / 2 - 1}" y="${cy - ow / 2}" width="${th + 2}" height="${ow}" fill="${BP.bg}"/>`;
    if (o.kind === "window") {
      g += [-th / 2, 0, th / 2].map(d => h
        ? `<line x1="${cx - ow / 2}" y1="${cy + d}" x2="${cx + ow / 2}" y2="${cy + d}" stroke="${col}" stroke-width="1.1"/>`
        : `<line x1="${cx + d}" y1="${cy - ow / 2}" x2="${cx + d}" y2="${cy + ow / 2}" stroke="${col}" stroke-width="1.1"/>`).join("");
    } else {
      // door leaf + swing arc; flip changes which side it opens to
      let sgn = o.flip ? 1 : -1;
      if (o.main) sgn = -1; // main door swings inwards (into the house, i.e. up in the drawing)
      if (h) {
        const hx = cx - ow / 2, ly = cy + sgn * ow;
        g += `<line x1="${hx}" y1="${cy}" x2="${hx}" y2="${ly}" stroke="${col}" stroke-width="1.5"/>
          <path d="M${hx} ${ly} A${ow} ${ow} 0 0 ${sgn < 0 ? 1 : 0} ${cx + ow / 2} ${cy}" fill="none" stroke="${sel ? BP.accent : BP.soft}" stroke-width=".9" stroke-dasharray="3 2"/>`;
      } else {
        const hy = cy + ow / 2, lx = cx - sgn * ow;
        g += `<line x1="${cx}" y1="${hy}" x2="${lx}" y2="${hy}" stroke="${col}" stroke-width="1.5"/>
          <path d="M${lx} ${hy} A${ow} ${ow} 0 0 ${sgn < 0 ? 1 : 0} ${cx} ${cy - ow / 2}" fill="none" stroke="${sel ? BP.accent : BP.soft}" stroke-width=".9" stroke-dasharray="3 2"/>`;
      }
    }
    // hit area for selecting/dragging
    if (opts.editable) g += h
      ? `<rect class="opening" data-o="${k}" x="${cx - ow / 2}" y="${cy - 9}" width="${ow}" height="18" fill="${clash ? "#ff6b6b55" : sel ? "#ffd16633" : "transparent"}" style="cursor:ew-resize"/>`
      : `<rect class="opening" data-o="${k}" x="${cx - 9}" y="${cy - ow / 2}" width="18" height="${ow}" fill="${clash ? "#ff6b6b55" : sel ? "#ffd16633" : "transparent"}" style="cursor:ns-resize"/>`;
  });

  // Labels
  rooms.forEach(r => {
    const cx = X(r.x + r.w / 2), cy = Y(r.y + r.d / 2), fs = Math.max(8, Math.min(13, r.w * PX / 8));
    g += `<text x="${cx}" y="${cy - 2}" fill="${BP.line}" font-size="${fs}" font-weight="700" text-anchor="middle" letter-spacing=".5" pointer-events="none">${esc(r.name).toUpperCase()}</text>
      <text x="${cx}" y="${cy + fs}" fill="${BP.soft}" font-size="${fs * 0.8}" text-anchor="middle" pointer-events="none">${fmtM(r.w)} × ${fmtM(r.d)} · ${fmtM(r.w * r.d)} m²</text>`;
  });

  // Dimension chains: top (x breaks), right (y breaks), plus overall
  const xs = [...new Set(rooms.flatMap(r => [r1(r.x), r1(r.x + r.w)]).concat([0, W].map(r1)))].filter(v => v >= 0 && v <= W).sort((a, b) => a - b);
  const ys = [...new Set(rooms.flatMap(r => [r1(r.y), r1(r.y + r.d)]).concat([0, L].map(r1)))].filter(v => v >= 0 && v <= L).sort((a, b) => a - b);
  for (let i = 1; i < xs.length; i++) if (xs[i] - xs[i - 1] > 0.3) g += dimLine(X(xs[i - 1]), M - 22, X(xs[i]), M - 22, fmtM(xs[i] - xs[i - 1]));
  for (let i = 1; i < ys.length; i++) if (ys[i] - ys[i - 1] > 0.3) g += dimLine(X(W) + 22, Y(ys[i - 1]), X(W) + 22, Y(ys[i]), fmtM(ys[i] - ys[i - 1]), 12);
  g += dimLine(X(0), M - 46, X(W), M - 46, fmtM(W) + " m") + dimLine(M - 30, Y(0), M - 30, Y(L), fmtM(L) + " m");

  // Selection handles
  if (opts.editable && opts.sel != null && rooms[opts.sel]) {
    const r = rooms[opts.sel];
    [["nw", r.x, r.y + r.d], ["ne", r.x + r.w, r.y + r.d], ["sw", r.x, r.y], ["se", r.x + r.w, r.y]].forEach(([h, x, y]) =>
      g += `<rect class="handle" data-h="${h}" x="${X(x) - 7}" y="${Y(y) - 7}" width="14" height="14" fill="${BP.accent}" stroke="${BP.bg}" style="cursor:${h === "nw" || h === "se" ? "nwse" : "nesw"}-resize"/>`);
  }

  g += `<text x="${X(W / 2)}" y="${Y(0) + 30}" fill="${BP.accent}" font-size="11" text-anchor="middle" letter-spacing="3">▲ FRONT / STREET</text>`;
  g += northArrow(36, 36);
  g += titleBlock(vw - 250, vh - 62, 236, opts.project || "Construct", `FLOOR ${floor.level} PLAN`, `Scale NTS · dimensions in metres · ${new Date().toLocaleDateString()}`);
  return { inner: bpDefs(id) + g, vw, vh, svg: `<svg viewBox="0 0 ${vw} ${vh}" style="width:100%;max-width:760px;touch-action:none;border-radius:10px">${bpDefs(id)}${g}</svg>`, X, Y, PX, M, W, L };
}

const SIDES = {
  front: { label: "FRONT ELEVATION", len: p => p.width, on: (o, p) => o.dir === "h" && o.y < 0.05, u: (o, p) => o.x },
  back:  { label: "REAR ELEVATION",  len: p => p.width, on: (o, p) => o.dir === "h" && o.y > p.length - 0.05, u: (o, p) => p.width - o.x },
  left:  { label: "LEFT ELEVATION",  len: p => p.length, on: (o, p) => o.dir === "v" && o.x < 0.05, u: (o, p) => p.length - o.y },
  right: { label: "RIGHT ELEVATION", len: p => p.length, on: (o, p) => o.dir === "v" && o.x > p.width - 0.05, u: (o, p) => o.y },
};

/** Elevation of one side (front/back/left/right) as blueprint SVG, built from each floor's exterior openings. */
function elevationSVG(floors, p, side = "front", opts = {}) {
  const S = SIDES[side], Wd = S.len(p), F = floors.length, ov = p.overhang ?? 0.6;
  const hs = floors.map(f => f.height || +p.floorHeight || 3.5), lvl = hs.map((_, i) => hs.slice(0, i).reduce((a, b) => a + b, 0));
  const TOT = hs.reduce((a, b) => a + b, 0);
  const pitch = (p.pitch ?? 30) * Math.PI / 180, gableEnd = side === "front" || side === "back";
  const roofH = p.roof === "flat" ? 0.9 : (p.width / 2 + ov) * Math.tan(pitch);
  const PX = 380 / Math.max(Wd + 2 * ov, (TOT + roofH) * 1.25), M = 70, id = opts.uid || "e" + side;
  const vw = (Wd + 2 * ov) * PX + 2 * M + 70, base = M + 20 + (TOT + roofH) * PX, vh = base + 100;
  const X = u => M + (u + ov) * PX, Y = h => base - h * PX;
  let g = `<rect width="${vw}" height="${vh}" fill="${BP.bg}"/><rect width="${vw}" height="${vh}" fill="url(#g2${id})" opacity=".55"/>`;
  g += `<line x1="${M - 30}" y1="${base}" x2="${X(Wd + ov) + 30}" y2="${base}" stroke="${BP.line}" stroke-width="2.5"/>
    <rect x="${M - 30}" y="${base}" width="${X(Wd + ov) + 60 - M}" height="10" fill="url(#hatch${id})" opacity=".7"/>
    <rect x="${X(0)}" y="${Y(TOT)}" width="${Wd * PX}" height="${TOT * PX}" fill="#ffffff06" stroke="${BP.line}" stroke-width="2"/>`;
  floors.forEach((f, i) => {
    const y0 = lvl[i];
    if (i) g += `<line x1="${X(0)}" x2="${X(Wd)}" y1="${Y(y0)}" y2="${Y(y0)}" stroke="${BP.line}" stroke-width="1.1" stroke-dasharray="8 4"/>`;
    (f.openings || []).filter(o => S.on(o, p)).forEach(o => {
      const u = S.u(o, p), x = X(u - o.w / 2), w = o.w * PX, top = Y(y0 + o.sill + o.h), hh = o.h * PX;
      if (o.kind === "door") g += `<rect x="${x}" y="${top}" width="${w}" height="${hh}" fill="none" stroke="${BP.line}" stroke-width="1.6"/>
          <circle cx="${x + w * 0.8}" cy="${top + hh * 0.52}" r="2.3" fill="${BP.line}"/>`;
      else g += `<rect x="${x}" y="${top}" width="${w}" height="${hh}" fill="#ffffff10" stroke="${BP.line}" stroke-width="1.4"/>
          <line x1="${x + w / 2}" x2="${x + w / 2}" y1="${top}" y2="${top + hh}" stroke="${BP.line}" stroke-width=".8"/>
          <line x1="${x - 3}" x2="${x + w + 3}" y1="${top + hh}" y2="${top + hh}" stroke="${BP.line}" stroke-width="2"/>`;
    });
  });
  const top = TOT;
  if (p.roof === "flat") {
    g += `<rect x="${X(-0.1)}" y="${Y(top + 0.9)}" width="${(Wd + 0.2) * PX}" height="${0.9 * PX}" fill="none" stroke="${BP.line}" stroke-width="2"/>
      <line x1="${X(-0.1)}" x2="${X(Wd + 0.1)}" y1="${Y(top + 0.15)}" y2="${Y(top + 0.15)}" stroke="${BP.soft}"/>`;
  } else {
    // Ridge runs front-to-back: gable ends face front/back; sides show the roof slope.
    let pts;
    if (gableEnd) {
      const rl = p.roof === "hip" ? Wd * 0.3 : Wd / 2, rr = p.roof === "hip" ? Wd * 0.7 : Wd / 2;
      pts = [[-ov, top - 0.1], [rl, top + roofH], [rr, top + roofH], [Wd + ov, top - 0.1]];
    } else {
      const inset = p.roof === "hip" ? Math.min(Wd / 2 - 0.2, p.width / 2 + ov) : -ov;
      pts = [[-ov, top - 0.1], [inset, top + roofH], [Wd - inset, top + roofH], [Wd + ov, top - 0.1]];
    }
    g += `<polygon points="${pts.map(([u, h]) => `${X(u)},${Y(h)}`).join(" ")}" fill="url(#hatch${id})" fill-opacity=".35" stroke="${BP.line}" stroke-width="2"/>`;
    if (gableEnd) g += `<text x="${X(Wd * 0.12)}" y="${Y(top + roofH * 0.45)}" fill="${BP.accent}" font-size="11">${Math.round(p.pitch ?? 30)}°</text>`;
  }
  const lv = (h, label) => `<line x1="${X(Wd + ov) + 8}" x2="${X(Wd + ov) + 50}" y1="${Y(h)}" y2="${Y(h)}" stroke="${BP.line}" stroke-width=".8"/>
    <polygon points="${X(Wd + ov) + 14},${Y(h)} ${X(Wd + ov) + 20},${Y(h) - 7} ${X(Wd + ov) + 8},${Y(h) - 7}" fill="${BP.line}"/>
    <text x="${X(Wd + ov) + 24}" y="${Y(h) - 3}" fill="${BP.line}" font-size="10">${label}</text>`;
  [...lvl, TOT].forEach((h, i) => g += lv(h, (i ? "+" : "±") + h.toFixed(2)));
  if (p.roof !== "flat") g += lv(top + roofH, "+" + (top + roofH).toFixed(2));
  g += dimLine(X(0), base + 26, X(Wd), base + 26, fmtM(Wd) + " m", 14);
  g += titleBlock(vw - 220, 10, 206, opts.project || "Construct", S.label, `Scale NTS · ${p.roof} roof`);
  return `<svg viewBox="0 0 ${vw} ${vh}" style="width:100%;border-radius:10px">${bpDefs(id)}${g}</svg>`;
}

/** Overlap / unassigned area check for warnings. */
function layoutCheck(rooms, W, L) {
  let overlap = 0;
  for (let i = 0; i < rooms.length; i++) for (let j = i + 1; j < rooms.length; j++) {
    const a = rooms[i], b = rooms[j];
    overlap += Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.d, b.y + b.d) - Math.max(a.y, b.y));
  }
  const used = rooms.reduce((s, r) => s + r.w * r.d, 0) - overlap;
  return { overlap: r1(overlap), empty: r1(Math.max(0, W * L - used)) };
}
