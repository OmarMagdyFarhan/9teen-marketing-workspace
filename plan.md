# Voiceflow Marketing Workspace — Managed Website Migration

## Implementation

Migrate the completed React/Vite workspace into the initialized Manus WebDev project, preserving its local-storage data model and existing source tree. Serve it as a static Vite build because the current product is a browser-local workspace and does not require a server or managed database for its existing functionality.

The application remains a single-page workspace: Home, Customer Voice, Pivot Analysis, Readers/Strategy, awareness comparison, copy brief, and settings are internal views selected by the existing shell. `/manus-routes.json` declares the top-level route for platform discovery. The existing dark/purple design system, source-first Customer Voice model, CSV/Excel import wizard, emoji Sentiment controls, responsive table behavior, and Pivot chart/table/export experience are retained.

## Project structure

- `client/src`: migrated React application and feature components.
- `client/public`: brand mark and route manifest.
- `client/index.html`: browser metadata and app entrypoint.
- `vite.config.ts`: static Vite build and preview configuration.
- `app.config.ts`: managed project branding metadata.
- `TODO.md`: delivery outcomes and publication state.

## Deployment

Use the static WebDev deployment contract with a pinned pnpm install/build command and `dist` as the output directory. Publish only after a successful production build and Preview readiness check.
