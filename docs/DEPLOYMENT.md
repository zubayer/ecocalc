# Deployment

The app builds to static files in `dist/`. Any static host works. Routes are client-side, so the host must fall back to `index.html` for unknown paths. Both configs below already do this.

## Vercel (current live site)

`vercel.json` sets the build command (`npm run build`), the output directory (`dist`), the Vite framework preset and SPA rewrites. With the GitHub repository connected to the Vercel project:

- pushes to `main` deploy to production
- pushes to other branches create preview deployments

If the project was created when the repo was a single static `index.html`, check **Project Settings → Build & Development Settings**. The values in `vercel.json` override the dashboard, but if a build fails, make sure *Framework Preset* is Vite (or Other) and *Output Directory* is `dist`. Node 20 or newer is required.

## Netlify

`netlify.toml` sets `command = "npm run build"`, `publish = "dist"` and a `/* → /index.html` 200 redirect.

## GitHub Pages

Pages serves from a sub-path, so build with a base path and add a 404 fallback:

```bash
npx vite build --base=/ecocalc/
cp dist/index.html dist/404.html
```

Then publish `dist/` (for example with `actions/deploy-pages`).

## Local

```bash
npm install
npm run build
npx vite preview   # http://localhost:4173
```

## Checks before release

```bash
npm test                 # unit tests
npm run build            # type-check + build
npx playwright test      # browser tests (desktop + mobile)
```
