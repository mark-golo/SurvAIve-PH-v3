# SurvAIve PH v3 — Design System: Ocean Blue

**Status:** Implemented · Phase 5 complete as of December 2026

---

## 1. Brand Palette

| Token | Hex | Intended Use |
|---|---|---|
| Deep Navy | `#060A19` | Brand identity, dark surfaces, headings on selected dark areas |
| Electric Cyan | `#00D3FF` | Active states, focus accents, live indicators, selected highlights |
| Ocean Blue | `#1677B8` | Primary actions, links, key secondary accents |
| Aqua Teal | `#37C1D4` | Icon accents, decorative details, secondary highlights |
| Pale Cyan | `#E8F8FC` | Subtle cards, icon containers, selected soft backgrounds |
| Light Blue | `#E8F0FA` | Information panels and selected content sections |

---

## 2. Semantic / Neutral Tokens

| Token | Light Value | Dark Value | Use |
|---|---|---|---|
| Background | `#FFFFFF` | `#060A19` | Primary page canvas |
| Surface | `#FFFFFF` | `#101827` | Cards and dialogs |
| Primary text | `#17212B` | `#F1F5F9` | Main readable text |
| Secondary text | `#64748B` | `#94A3B8` | Supporting/muted text |
| Border | `#E2E8F0` | `rgba(255,255,255,0.08)` | Dividers and outlines |
| Success | `#16845B` | `#22c55e` | Completed / safe state |
| Warning | `#92400e` | `#f59e0b` | Caution state |
| Critical | `#b91c1c` | `#ef4444` | Emergency / error state |
| Information | `#1677B8` | `#00D3FF` | Info / ocean blue accent |

---

## 3. CSS Variable Architecture

All tokens live in `frontend/src/index.css`. Two blocks:

### `:root` block — dark-theme defaults (app default)

```css
--neon-blue:   #00d4ff    /* Electric Cyan — active/live indicator */
--neon-green:  #22c55e
--neon-red:    #ef4444
--neon-orange: #f97316
--neon-amber:  #f59e0b
--neon-violet: #8b5cf6
--color-muted: #94a3b8
```

### `.light-theme` block — remapped accessible values (WCAG AA on #FFFFFF)

```css
--neon-red:    #b91c1c   /* 7.2:1 on white */
--neon-orange: #c2410c   /* 5.1:1 on white */
--neon-amber:  #92400e   /* 5.4:1 on white */
--neon-green:  #15803d   /* 5.4:1 on white */
--neon-blue:   #1677B8   /* 4.6:1 on white */
--neon-violet: #5b21b6   /* 7.0:1 on white */
--color-muted: #475569   /* 5.9:1 on white */
```

---

## 4. Theme Mechanism

The theme is controlled by a `.light-theme` CSS class on the outermost layout wrapper (not `data-theme`, not Tailwind `dark:` prefix).

Theme preference is stored per-role:
- `getVictimTheme()` / `resolveTheme()` — `frontend/src/lib/victimTheme.js`
- `getAdminTheme()` — same module
- `getResponderTheme()` — same module

---

## 5. Typography Rules

- Font: system sans-serif stack (Inter where available)
- Scale: `text-xs` (10–11px), `text-sm` (12–13px), body, `text-base`, heading
- Headings: `font-black` or `font-bold`
- Labels/badges: `font-semibold`, `uppercase`, `tracking-wider`

---

## 6. Shared Components

Located in `frontend/src/components/ui/`:

| Component | Purpose |
|---|---|
| `GlassCard` | Glass-morphism card surface |
| `NeonButton` | Primary action button |
| `GlassInput` | Form input with glass style |
| `StatusBadge` | Incident/victim status chip |
| `StatCard` | Metric tile (value + label) |
| `OfflineIndicator` | Offline/sync status banner |
| `WeatherCard` | Weather summary tile |
| `PriorityCard` | Priority-colored incident card |
| `SOSButton` | Large SOS hold-to-confirm button |
| `NavBar` | Mobile bottom navigation |
| `ThemeToggle` | Light/dark toggle control |
| `ERDIPanel` | Emergency Response Delay Intelligence display |
| `AIReviewPanel` | AI analysis review and approval panel |
| `LogoutConfirmDialog` | Role-aware logout confirmation |
| `EmptyState` | Zero-records placeholder |
| `LoadingState` | Data-fetching spinner |
| `ErrorState` | Fetch-failed placeholder with retry |

---

## 7. WCAG 2.2 AA Compliance

Phase 5 (prior sessions) audited and fixed contrast failures across all 4 roles in both themes. Key patterns resolved:

- `text-*-400` classes on white → overridden in `.light-theme` via `index.css`
- `bg-*-900/x` badge chip backgrounds → overridden
- `hover:text-white` on white backgrounds → overridden
- Hardcoded neon hex in `style={{ color }}` inline props → replaced with CSS vars throughout

The `.light-theme` CSS var remapping ensures all role-specific color helper functions (`rateColor()`, `priColor()`, `SEV_COLOR`, etc.) automatically produce WCAG AA compliant values when the light theme is active.

---

## 8. Color Usage Rules

- Light theme primary page background: `#FFFFFF` (pure white dominant area)
- Electric Cyan (`#00D3FF`) reserved for active/live indicators — not long body text
- Do not use color alone to communicate status — always pair with text or icon
- Emergency severity colors remain semantically distinct from brand — do not recolor SOS indicators cyan
