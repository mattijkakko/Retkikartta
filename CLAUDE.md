# Retkikartta

Hiking and trail planning PWA, optimized for **iPhone Safari**. UI language is **Finnish**; code, comments, commits and PRs are in **English**.

## Stack

- Svelte 5 (runes, `$state`) + Vite 6 + `vite-plugin-pwa`
- Leaflet for maps (Finnish base maps incl. Maanmittauslaitos, plus other tile layers)
- Deployed to GitHub Pages under base path `/Retkikartta/` (see `vite.config.js`)

## Structure

- `src/App.svelte`, `src/main.js` – entry
- `src/lib/state.svelte.js` – shared app state (`st`)
- `src/lib/api.js` – external APIs: geocoding (Nominatim), routing (GraphHopper / OpenRouteService), elevation
- `src/lib/gpx.js` – GPX import/export
- `src/lib/storage.js` – GPS track persistence in `localStorage`
- `src/lib/utils.js` – speeds, terrain coefficients, helpers
- `src/lib/components/` – UI; `MapView.svelte` is the largest and holds most map logic

## Commands

```sh
npm ci
npm run dev      # local dev server
npm run build    # must succeed before opening a PR
npm run preview  # serve the production build
```

API keys for local development go in `.env.local` (gitignored; see `.env.example`). In CI they come from GitHub Secrets (`VITE_GH_KEY`, `VITE_ORS_KEY`, `VITE_MML_KEY`).

**Note:** `VITE_*` variables are embedded in the client bundle and are therefore public. Only use keys that are acceptable to expose (restricted by domain or usage).

## Workflow

- `main` auto-deploys via GitHub Actions. **Never push to `main`.** Work in a branch (`feature/…`, `fix/…`, `chore/…`) and open a PR; Matti merges.
- Before starting, check the current state (`git log`, open branches/PRs) instead of assuming earlier plans were carried out.
- Ask before guessing when requirements are unclear.

## Testing

No automated tests yet. Minimum: `npm run build` passes, and the affected feature is checked in `npm run dev` on a narrow mobile viewport. Mention in the PR anything that needs checking on a real iPhone (GPS, touch drawing, PWA install/offline).

## Pull requests and review

PR descriptions must stand on their own: what changed, why, how it was tested, and which parts are risky. Reviews are done in a separate Claude session with no access to the authoring conversation, so the PR and this file are all the reviewer gets.

When reviewing, report findings prioritized as **critical / should fix / nit**, and do not push changes to the branch unless asked.

### Review checklist

- Does the change do what the PR says? Does `npm run build` pass?
- Touch and mobile behavior intact (drawing, menus, GPS tracking)?
- No new secrets in code; no new keys added as `VITE_*` that should stay private.
- External API calls: timeouts and error handling, no API keys in logs.
- Saved GPS track format in `localStorage` unchanged, or migrated?
- PWA caching (`vite.config.js`): no accidental caching of API responses that should stay fresh.
