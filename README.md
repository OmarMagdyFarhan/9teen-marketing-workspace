# 9teen customer research workspace

A single-page workspace for customer voice, product research and competitor ads. All data lives in the browser's own storage; nothing is sent anywhere.

## Run it locally

    pnpm install
    pnpm dev

## Build

    pnpm build

## Deploy

The live site is the built app in `docs/`, served by GitHub Pages from the `main` branch. Rebuild it with:

    npx vite build --base=./ --outDir docs

Vercel: import this repository as a Vite project. Framework preset Vite, build command `pnpm build`, output directory `dist`. No environment variables are needed.
