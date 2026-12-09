# SurvAIve PH v3 — Performance Baseline

Record Lighthouse and bundle measurements here before and after optimizations to track regressions.

---

## Lighthouse targets

| Metric | Target | Notes |
|---|---|---|
| Performance | ≥ 80 | Measured on a throttled mid-range Android device |
| Accessibility | ≥ 90 | WCAG 2.1 AA |
| Best Practices | ≥ 90 | |
| PWA | ≥ 85 | Service worker, offline support, manifest |

**How to run:** Chrome DevTools → Lighthouse → Mobile → Generate report on `http://localhost:5173`.

---

## Bundle size targets

| Chunk | Target |
|---|---|
| `index.js` (main bundle, without lazy chunks) | ≤ 300 KB gzipped |
| Lazy chunk: SituationalAwareness | ≤ 80 KB gzipped |
| Lazy chunk: AdminAnalytics | ≤ 80 KB gzipped |
| Lazy chunk: ResponderAssistant | ≤ 60 KB gzipped |

**How to run:**
```bash
cd frontend
npm run build
npx vite-bundle-visualizer   # or: npx rollup-plugin-visualizer
```

---

## Baseline snapshot

> Fill in after first production build.

| Date | Build mode | index.js | Total JS | Lighthouse Perf | Notes |
|---|---|---|---|---|---|
| (pending) | web | — | — | — | Pre-lazy-load baseline |
| (pending) | web | — | — | — | Post-lazy-load (Phase 6) |

---

## Key observations

- Recharts is the largest dependency (~120 KB gzipped). It's used only in AdminAnalytics and SituationalAwareness — both are now lazy-loaded.
- The AI lexicon (`lexicon.js`) is ~20 KB and cannot be lazy-loaded because it's needed immediately on SOS report load.
- Framer Motion is ~40 KB gzipped. If Lighthouse Performance drops below 80, consider replacing motion animations in victim/responder pages with CSS transitions.
