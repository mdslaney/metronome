# Mobile-first static web app starter

A blank, installable mobile-first starter with a native `<app-root>` component and offline support. Clone the repository to start a project, or select **Use this template** on GitHub when that option is available.

## Develop locally

Run these commands from the repository root. To install the configured Node 26 LTS version with nvm, run `nvm install` first.

```sh
nvm use
npm install
npm run dev
```

Open the local URL printed by Vite. The starter page is blank and reloads as you edit it. The service worker registers only in production builds.

## Start building

Set your page title and language in [index.html](index.html), then build your app in [app.js](app.js). Start with the narrow layout and follow the [mobile-first guidance](AGENTS.md#mobile-first-design). Use the [spec](docs/spec.md) and [roadmap](docs/roadmap.md) to document your project and track progress.

## Build and preview

Run `npm run build` to generate the static site in `dist/` and `npm run preview` to preview that build locally. Deploy the contents of `dist/` to a static host at the site root or under a subpath.

## Install and customize

The production build is a progressive web app. Serve it over HTTPS, or preview it on localhost, then use the browser’s **Install app** or **Add to Home Screen** action. After the first successful load caches the build, the app shell reopens offline. New builds take effect after open app windows close.

Update the page title and theme color in `index.html` and the names and colors in `public/manifest.webmanifest`. Replace the placeholder PNG icons in `public/icons/`, keeping the listed sizes or updating the references. Use a full-bleed background and keep the main mark centered inside the maskable icon’s safe area. Keep the manifest, service worker, and asset paths relative to support root and subpath hosting.
