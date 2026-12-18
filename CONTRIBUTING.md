# Contributing to Construct

Thanks for helping families plan their homes better! 🏗️
You don't need to be a developer — engineers, quantity surveyors and architects can contribute data and expertise.

## Ways to help
- 🌍 **Add a country price set** — the most valuable contribution (see below).
- 📐 **Domain review** — check our quantity rules and durations against your practice; open an issue with corrections.
- 🐛 **Report bugs** — steps, browser, and a saved project file if possible.
- 🧑‍💻 **Code** — pick something from the [roadmap](README.md#️-roadmap--good-first-issues).
- 🌐 **Translate** the UI.

## Adding a country price set
1. In `prices.js`, copy the `ID` block and give it your ISO country code.
2. Set `country`, `currency` (ISO 4217, e.g. `MYR`) and `locale` (e.g. `ms-MY`).
3. Fill every key in `prices` with a local unit price (materials + labour, in the unit shown in the comment).
4. Put your source in `source` (supplier quotes, government unit-price list, QS handbook, year, city).
5. Run `node test.js`, open `index.html`, pick your country, and check the cost per m² looks realistic.

## Dev setup
No build step. Edit files, refresh the browser.
- `engine.js` — calculations (keep it DOM-free so it stays testable)
- `index.html` — UI
- `node test.js` — must pass before a PR

## Pull request checklist
- [ ] One change per PR
- [ ] `node test.js` passes
- [ ] No frameworks or build tools — keep it a single-file app
- [ ] Screenshot for UI changes
- [ ] Sources cited for any price or engineering rule you add

## Code of conduct
Be kind, be constructive, assume good intent.
