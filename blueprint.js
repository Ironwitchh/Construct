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
function exteriorEdges(r, W, L, e = 0.05) {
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

  // Windows (on exterior edges) and doors (on an interior edge facing the centre)
  rooms.forEach(r => {
    const t = r.type || r.name;
    if (t === "Stairs") return;
    exteriorEdges(r, W, L).forEach(edge => {
      const len = edge === "front" || edge === "back" ? r.w : r.d;
      if (len < 1.2) return;
      const ww = Math.min(t === "Bathroom" ? 0.6 : 1.5, len * 0.5) * PX, th = EXT_WALL * PX;
      let cx, cy, horiz = edge === "front" || edge === "back";
      if (edge === "front") { cx = X(r.x + r.w / 2); cy = Y(0); }
      if (edge === "back") { cx = X(r.x + r.w / 2); cy = Y(L); }
      if (edge === "left") { cx = X(0); cy = Y(r.y + r.d / 2); }
      if (edge === "right") { cx = X(W); cy = Y(r.y + r.d / 2); }
      // front door instead of window on the living room front
      if (edge === "front" && t === "Living") {
        const dw = 1.0 * PX;
        g += `<rect x="${cx - dw / 2}" y="${cy - th / 2 - 1}" width="${dw}" height="${th + 2}" fill="${BP.bg}"/>
          <line x1="${cx - dw / 2}" y1="${cy}" x2="${cx - dw / 2}" y2="${cy - dw}" stroke="${BP.line}" stroke-width="1.5"/>
          <path d="M${cx - dw / 2} ${cy - dw} A${dw} ${dw} 0 0 1 ${cx + dw / 2} ${cy}" fill="none" stroke="${BP.soft}" stroke-width=".9" stroke-dasharray="3 2"/>`;
        return;
      }
      g += horiz
        ? `<rect x="${cx - ww / 2}" y="${cy - th / 2 - 1}" width="${ww}" height="${th + 2}" fill="${BP.bg}"/>
           ${[-th / 2, 0, th / 2].map(o => `<line x1="${cx - ww / 2}" y1="${cy + o}" x2="${cx + ww / 2}" y2="${cy + o}" stroke="${BP.line}" stroke-width="1"/>`).join("")}`
        : `<rect x="${cx - th / 2 - 1}" y="${cy - ww / 2}" width="${th + 2}" height="${ww}" fill="${BP.bg}"/>
           ${[-th / 2, 0, th / 2].map(o => `<line x1="${cx + o}" y1="${cy - ww / 2}" x2="${cx + o}" y2="${cy + ww / 2}" stroke="${BP.line}" stroke-width="1"/>`).join("")}`;
    });
    // interior door: on the edge closest to the plan centre that is not exterior
    const ext = exteriorEdges(r, W, L), cands = ["front", "back", "left", "right"].filter(e => !ext.includes(e));
    if (!cands.length) return;
    const c = { x: W / 2, y: L / 2 }, rc = { x: r.x + r.w / 2, y: r.y + r.d / 2 };
    const score = e => ({ front: rc.y - c.y, back: c.y - rc.y, left: rc.x - c.x, right: c.x - rc.x }[e]);
    const edge = cands.sort((a, b) => score(b) - score(a))[0];
    const horiz = edge === "front" || edge === "back", len = horiz ? r.w : r.d;
    if (len < 1) return;
    const dw = Math.min(0.8, len * 0.6) * PX, th = INT_WALL * PX;
    if (horiz) {
      const cx = X(r.x + Math.min(0.5 + 0.4, r.w / 2)), cy = Y(edge === "front" ? r.y : r.y + r.d), dir = edge === "front" ? -1 : 1;
      g += `<rect x="${cx - dw / 2}" y="${cy - th / 2 - 1}" width="${dw}" height="${th + 2}" fill="${BP.bg}"/>
        <line x1="${cx - dw / 2}" y1="${cy}" x2="${cx - dw / 2}" y2="${cy + dir * dw}" stroke="${BP.line}" stroke-width="1.3"/>
        <path d="M${cx - dw / 2} ${cy + dir * dw} A${dw} ${dw} 0 0 ${dir > 0 ? 0 : 1} ${cx + dw / 2} ${cy}" fill="none" stroke="${BP.soft}" stroke-width=".8" stroke-dasharray="3 2"/>`;
    } else {
      const cy = Y(r.y + Math.min(0.9, r.d / 2)), cx = X(edge === "left" ? r.x : r.x + r.w), dir = edge === "left" ? 1 : -1;
      g += `<rect x="${cx - th / 2 - 1}" y="${cy - dw / 2}" width="${th + 2}" height="${dw}" fill="${BP.bg}"/>
        <line x1="${cx}" y1="${cy + dw / 2}" x2="${cx + dir * dw}" y2="${cy + dw / 2}" stroke="${BP.line}" stroke-width="1.3"/>
        <path d="M${cx + dir * dw} ${cy + dw / 2} A${dw} ${dw} 0 0 ${dir > 0 ? 0 : 1} ${cx} ${cy - dw / 2}" fill="none" stroke="${BP.soft}" stroke-width=".8" stroke-dasharray="3 2"/>`;
    }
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

/** Front elevation as blueprint SVG, derived from the front-most rooms of each floor. */
function elevationSVG(floors, p, opts = {}) {
  const W = +p.width, H = +p.floorHeight || 3.5, F = floors.length, ov = p.overhang ?? 0.6, pitch = (p.pitch ?? 30) * Math.PI / 180;
  const roofH = p.roof === "flat" ? 0.9 : (W / 2 + ov) * Math.tan(pitch);
  const totalH = F * H + roofH + 0.6, PX = 520 / Math.max(W + 2 * ov, totalH * 1.1), M = 80, id = opts.uid || "e";
  const vw = (W + 2 * ov) * PX + 2 * M + 60, base = M + (F * H + roofH) * PX, vh = base + 110;
  const X = x => M + (x + ov) * PX, Y = h => base - h * PX;
  let g = `<rect width="${vw}" height="${vh}" fill="${BP.bg}"/><rect width="${vw}" height="${vh}" fill="url(#g2${id})" opacity=".55"/>`;
  // ground
  g += `<line x1="${M - 40}" y1="${base}" x2="${X(W + ov) + 40}" y2="${base}" stroke="${BP.line}" stroke-width="2.5"/>
    <rect x="${M - 40}" y="${base}" width="${X(W + ov) + 80 - M}" height="10" fill="url(#hatch${id})" opacity=".7"/>`;
  // walls
  g += `<rect x="${X(0)}" y="${Y(F * H)}" width="${W * PX}" height="${F * H * PX}" fill="#ffffff06" stroke="${BP.line}" stroke-width="2"/>`;
  floors.forEach((f, i) => {
    const y0 = i * H;
    if (i) g += `<line x1="${X(0)}" x2="${X(W)}" y1="${Y(y0)}" y2="${Y(y0)}" stroke="${BP.line}" stroke-width="1.2" stroke-dasharray="8 4"/>`;
    const front = f.rooms.filter(r => r.y < 0.05 && (r.type || r.name) !== "Stairs");
    front.forEach(r => {
      const t = r.type || r.name, cx = r.x + r.w / 2;
      if (i === 0 && t === "Living") {
        const dw = 1.0, dh = 2.2;
        g += `<rect x="${X(cx - dw - 0.2)}" y="${Y(dh)}" width="${dw * PX}" height="${dh * PX}" fill="none" stroke="${BP.line}" stroke-width="1.5"/>
          <circle cx="${X(cx - 0.35)}" cy="${Y(1.05)}" r="2.5" fill="${BP.line}"/>`;
        if (r.w > 2.6) g += win(cx + 0.7, y0 + 1.0, Math.min(1.5, r.w - 2.6), 1.2);
      } else {
        const ww = Math.min(t === "Bathroom" ? 0.6 : 1.5, r.w * 0.55), wh = t === "Bathroom" ? 0.5 : 1.2;
        g += win(cx, y0 + (t === "Bathroom" ? 1.6 : 1.0), ww, wh);
      }
    });
  });
  function win(cx, sill, w, h) {
    return `<rect x="${X(cx - w / 2)}" y="${Y(sill + h)}" width="${w * PX}" height="${h * PX}" fill="#ffffff10" stroke="${BP.line}" stroke-width="1.4"/>
      <line x1="${X(cx)}" x2="${X(cx)}" y1="${Y(sill + h)}" y2="${Y(sill)}" stroke="${BP.line}" stroke-width=".8"/>
      <line x1="${X(cx - w / 2) - 3}" x2="${X(cx + w / 2) + 3}" y1="${Y(sill)}" y2="${Y(sill)}" stroke="${BP.line}" stroke-width="2"/>`;
  }
  // roof
  const top = F * H;
  if (p.roof === "flat") {
    g += `<rect x="${X(-0.1)}" y="${Y(top + 0.9)}" width="${(W + 0.2) * PX}" height="${0.9 * PX}" fill="none" stroke="${BP.line}" stroke-width="2"/>
      <line x1="${X(-0.1)}" x2="${X(W + 0.1)}" y1="${Y(top + 0.15)}" y2="${Y(top + 0.15)}" stroke="${BP.soft}"/>`;
  } else {
    const ridgeL = p.roof === "hip" ? W * 0.3 : W / 2, ridgeR = p.roof === "hip" ? W * 0.7 : W / 2;
    g += `<polygon points="${X(-ov)},${Y(top - 0.1)} ${X(ridgeL)},${Y(top + roofH)} ${X(ridgeR)},${Y(top + roofH)} ${X(W + ov)},${Y(top - 0.1)}"
      fill="url(#hatch${id})" fill-opacity=".35" stroke="${BP.line}" stroke-width="2"/>
      <text x="${X(W * 0.15)}" y="${Y(top + roofH * 0.45)}" fill="${BP.accent}" font-size="11">${Math.round(p.pitch ?? 30)}°</text>`;
  }
  // levels
  const lv = (h, label) => `<line x1="${X(W + ov) + 8}" x2="${X(W + ov) + 50}" y1="${Y(h)}" y2="${Y(h)}" stroke="${BP.line}" stroke-width=".8"/>
    <polygon points="${X(W + ov) + 14},${Y(h)} ${X(W + ov) + 20},${Y(h) - 7} ${X(W + ov) + 8},${Y(h) - 7}" fill="${BP.line}"/>
    <text x="${X(W + ov) + 24}" y="${Y(h) - 3}" fill="${BP.line}" font-size="10">${label}</text>`;
  for (let i = 0; i <= F; i++) g += lv(i * H, (i ? "+" : "±") + (i * H).toFixed(2));
  if (p.roof !== "flat") g += lv(top + roofH, "+" + (top + roofH).toFixed(2));
  g += dimLine(X(0), base + 26, X(W), base + 26, fmtM(W) + " m", 14);
  g += titleBlock(vw - 250, vh - 62, 236, opts.project || "Construct", "FRONT ELEVATION", `Scale NTS · ${p.roof} roof · ${new Date().toLocaleDateString()}`);
  return `<svg viewBox="0 0 ${vw} ${vh}" style="width:100%;max-width:760px;border-radius:10px">${bpDefs(id)}${g}</svg>`;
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
