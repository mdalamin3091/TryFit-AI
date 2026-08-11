# Virtual Try-On — Frontend

Next.js 16 (App Router, Turbopack) + React 19 + Tailwind v4. The UI half of the [Virtual Try-On](../README.md) project.

**The backend must be running** on `:5000` — this app is a client for it. Full setup for both halves: [../docs/SETUP.md](../docs/SETUP.md).

## Run

```bash
npm install
cp .env.example .env.local     # NEXT_PUBLIC_API_URL=http://localhost:5000
npm run dev                    # :3000
```

## Commands

```bash
npm run dev
npm run build
npm start
npm run lint
npx tsc --noEmit
```

## Layout

```
app/         Routing only. Route files are thin — they render a feature component.
features/    Vertical slices, each owning api.ts, types.ts, store.ts, components/, hooks/, index.ts
components/  shadcn/ui generated primitives ONLY (components/ui/)
shared/      Hand-written cross-feature components/hooks/utils
lib/         App-wide infrastructure (fetch, query client, query keys, cn)
store/       Global cross-feature Zustand state
```

Path alias `@/*` → this directory.

## Rules worth knowing

- **Import a feature through `features/<name>/index.ts` only** — never reach into its `components/` or `hooks/`.
- **Server state → TanStack Query, always.** Zustand holds UI state only (open/closed, selection). Never cache API responses in a store.
- **Every cache key lives in `lib/query-keys.ts`** — no inline key arrays, or invalidation silently misses.
- **`lib/api.ts` and `next.config.ts` are a pair.** In the browser `API_BASE` is `''` and requests go to `/api/*`, which the rewrite proxies to Express so requests stay same-origin. `/uploads/*` is rewritten the same way — product, preset, and result images all live on the backend disk. Change one file without the other and every browser fetch breaks.
- **Tailwind v4 is CSS-first** — there is no `tailwind.config.js`. Theme tokens live in `app/globals.css` under `@theme inline`. Add primitives with `npx shadcn@latest add <component>`.
- **`brand` is the brass accent for calls to action; `accent` is shadcn's subtle-hover grey.** Not interchangeable — `bg-accent` on a button gets you a near-invisible dark surface.
- **React 19 lint rules are enforced** (`react-hooks/set-state-in-effect`, `react-hooks/purity`): never `setState` synchronously in an effect body, never call `Date.now()` during render.
- **This Next.js version diverges from training data** — see [AGENTS.md](./AGENTS.md) and read `node_modules/next/dist/docs/` before writing App Router code.

## Design language

"Fitting room": violet-leaning ink, warm bone text, brass as the only accent. Dark-only — there is no light variant. Three type roles that don't mix: Instrument Serif (`font-display`) for product names and section headings, Geist for body, Geist Mono uppercase with wide tracking for every label, eyebrow, button, and number.

Results are presented in a mirror pane (`MirrorPane`) with a drag-to-compare slider (`CompareSlider`) that opens at 12% — mostly showing the try-on, because that is what the shopper waited for.
