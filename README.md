<div align="center">

<img src="assets/banner.svg" alt="Construct" width="100%">

# 🏗️ Construct

### Plan, budget, schedule and monitor your house build — in one free app.

**From a few numbers to a floor plan, a priced bill of quantities, a Gantt chart, an S-curve and a live progress dashboard.**

[![License: MIT](https://img.shields.io/badge/License-MIT-f97316.svg)](LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-22d3ee.svg)](CONTRIBUTING.md)
[![Add your country](https://img.shields.io/badge/help%20wanted-add%20your%20country's%20prices-30a46c.svg)](#-add-your-countrys-prices)

</div>

---

Building a house is the biggest purchase most families ever make — yet planning it usually means scattered spreadsheets, a contractor's quote you can't check, and no idea whether the work is on time.

**Construct gives homeowners, small contractors and engineering students the same tools project-control engineers use** — Bill of Quantities, schedule, S-curve, earned value — without needing Primavera, MS Project or a degree.

> 🔓 No account, no server, no install. Open `index.html` and start planning. Your data stays in your browser.

## ✨ What it does

| Step | Module | Output |
|---|---|---|
| 1 | 🏠 **Project** | Plot size, roof, finish quality, start date — plus **per-floor settings**: height, bedrooms and bathrooms for each level |
| 2 | 📐 **Blueprint editor** | Blueprint-style floor plans for every level — **drag to move, drag corners to resize, add/rename/delete rooms; drag doors & windows along any wall, set width/height/sill, flip door swing; overlapping doors/windows are flagged in red** — with walls, dimension chains and title block. **Four elevations (front, rear, left, right)** generated from the plan, with adjustable roof pitch & overhang. Export to SVG. Edits flow straight into the budget. |
| 3 | 💰 **Budget (BoQ)** | 30+ work items with quantities computed from the design; editable unit prices; cost per m²; CSV export |
| 4 | 📅 **Schedule** | Work packages with dependencies and overlaps, Gantt chart with a "today" line; **export to MS Project (.xml) and Primavera P6 (.xer)** |
| 5 | 📈 **S-Curve** | Planned cumulative % weighted by cost, week by week, vs. actual progress |
| 6 | ✅ **Progress** | Update % complete per package; record weekly snapshots and actual cost |
| 7 | 📊 **Dashboard** | Status, planned vs actual, deviation, **SPI**, **CPI**, earned value, forecast finish date |

Plus: save/open project files, print everything to PDF, and hand the schedule to the tools professionals already use — MS Project and Primavera P6.

## ⚡ Quick start

**Use it right away:** download the repo and open `index.html` in any browser. That's it.

**Host it free:** fork the repo → Settings → Pages → deploy from `main`. Your Construct is live at `https://<you>.github.io/Construct`.

## 🌍 Add your country's prices

Construct ships with an indicative **Indonesia (IDR)** price set. **Every country deserves one — and this is the most valuable contribution you can make.**

1. Open [`prices.js`](prices.js), copy the `ID` block
2. Change the key (e.g. `MY`, `PH`, `IN`, `NG`, `US`), `country`, `currency`, `locale`
3. Fill in local unit prices (materials + labour) and **write your source** in `source`
4. Open a PR — your country appears in the price-set dropdown

Prices are always editable in the app, so even an approximate set helps people start.

## ⚠️ Honest disclaimer

Construct produces **planning estimates and concept sketches**, not engineering designs or official quotations. Structural sizes are rules of thumb. Always have the structure checked by a licensed engineer and get real quotes before you build.

## 🧩 How it works

```
prices.js   → unit price sets per country
engine.js   → pure functions: plan → quantities → schedule → S-curve → KPIs  (no DOM)
index.html  → the whole UI (vanilla JS + SVG, no build step, no dependencies)
test.js     → node test.js
```

Quantities come from the generated layout: wall lengths (perimeter + internal walls), openings, column grid, slab areas, roof area by pitch. Schedule durations scale with floor area and number of floors; package weights come from their cost share — exactly how an S-curve is built on a real project.

## 🗺️ Roadmap & good first issues

**🟢 Good first issues**
- [ ] 🌍 Price sets for more countries (see above)
- [ ] UI translations (Indonesian, Spanish, Portuguese, French…)
- [ ] Light theme for printing
- [ ] Add a carport / terrace option
- [ ] More room types (study, prayer room, storage)

**🟡 Intermediate**
- [ ] Snap rooms to each other's walls; auto-fill gaps
- [ ] Sections (potongan) A-A and B-B
- [ ] Import schedules back from MS Project / P6
- [ ] Working-day calendars & holidays per country
- [ ] Payment schedule (termin) linked to progress milestones
- [ ] Material list (cement bags, bricks, rebar kg) from the BoQ

**🔴 Big ideas**
- [ ] AI assistant: "design a 3-bedroom house for a 7×15 plot" → full plan
- [ ] Photo progress log per package with dates
- [ ] Multi-project portfolio dashboard for contractors
- [ ] 3D massing view (three.js)

Have an idea? [Open an issue](https://github.com/Ironwitchh/Construct/issues/new).

## 🤝 Contributing

Engineers, quantity surveyors, architects, students and developers are all welcome. See **[CONTRIBUTING.md](CONTRIBUTING.md)**.

## 📄 License

MIT © 2026 Roni Setiyawan — civil engineer & project-control planner.

<div align="center">

**If Construct helps you build your home, give it a ⭐ — and tell a friend who's building one.**

</div>
