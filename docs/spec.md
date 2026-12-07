# Starter spec

The starter provides a blank, unstyled page for new mobile-first progressive web apps.

- `index.html` loads `app.js` as a native JavaScript module.
- `app.js` registers `<app-root>` as the top-level web component. It starts empty.
- App layouts start at narrow phone widths and expand where the content needs more space. Controls support touch and keyboard input.
- Node 26 LTS and npm provide the development workflow. Vite serves the app with `npm run dev` and previews the build with `npm run preview`.
- `npm run build` writes static files to `dist/`. Relative asset URLs let the build run at a site root or a subpath.
- A web app manifest defines the installed app name, standalone display, colors, and icons. The template provides replaceable icon assets for desktop and mobile browsers.
- The production build generates a service worker with a revision and list of static build assets. It caches the shell after a successful online load, serves the cached shell offline, and waits for existing clients to close before updating. Worker scope and cache keys are specific to the deployment path.
- Installability and offline support use HTTPS in production. Localhost previews can exercise both features. The development server skips worker registration.

Replace this spec with the requirements and intended behavior of your app when you create a project from the template.
