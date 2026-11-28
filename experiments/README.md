# Feasibility experiments (throwaway)

Spike code for `../EVALUATION.md` §6. Not part of the implementation; do not copy into the
final repository without review. Synthetic data only. Results and interpretation are in EVALUATION.md.

Setup used (macOS 15.7 arm64): portable Node v24.22.3 (not installed system-wide), Google Chrome
158.0.8127.37 already installed. `npm install --ignore-scripts` from `package-lock.json` here.

| Script | Experiment |
|---|---|
| `scripts/build-inputs.mjs` | Writes synthetic JSON Resume inputs (security = the fixture oracle file itself; overflow = mechanical mapping of `overflow.input.json`; extended; hostile) |
| `scripts/render-pdf.mjs <name> [oracle]` | Schema validate → `resumed.render` + Even → Chrome PDF via playwright-core (JS off) → pdf.js text → oracle check |
| `scripts/render-pdf-theme.mjs` | Same, theme from `$THEME` |
| `scripts/render-pdf-offline.mjs` | Same, all network blocked when `OFFLINE=1` |
| `scripts/render-pdf-js.mjs` | Same, JavaScript on unless `NOJS=1` |
| `scripts/layout-order.mjs <name> '<json seq>'` | Stream-order vs position-sorted extraction order |
| `scripts/sqlite-fk.mjs` | `node:sqlite` composite FK / RESTRICT behaviour from SPEC §4 |
| `scripts/upstream-baseline.sh` | Variant-copy behaviour of the upstream app (needs the upstream dev server running) |

`out/` holds the generated HTML/PDF/text; `logs/` holds excerpts from the upstream install/build/boot.
