# Agent instructions

## Static web apps

- Ship files that a static host can serve. Keep application logic in the browser.
- Use HTML, CSS, and vanilla JavaScript. Use ES modules to share logic and native web components when UI benefits from reuse or encapsulation.
- Follow existing project conventions. Add small, maintained npm packages or build tooling only when they solve a concrete project need.
- Add runtime dependencies with `npm install <package>` and development dependencies with `npm install --save-dev <package>`. Let npm update `package.json` and `package-lock.json` together.
- Before the first officially published v1.0 release, support only the current interfaces and data formats. Reserve compatibility shims, legacy code paths, and migrations for supported releases starting with v1.0.
- When adding or changing features, refactor the affected code as needed to keep it simple and organized. Remove superseded code that falls outside the project’s compatibility requirements.
- Use semantic HTML and native controls. Make layouts responsive and ensure interactive elements have accessible labels and visible keyboard focus.
- Use browser storage when persistence is needed. Use `localStorage` for small settings and IndexedDB for larger or structured data. Keep secrets out of client code and browser storage.
- Verify changed flows over local HTTP and run existing project checks.

## Mobile-first design

- Build the narrow layout first in base CSS. Add wider layouts at content-driven `min-width` breakpoints.
- Use flexible widths and responsive media to keep content within the viewport.
- Give touch controls generous hit areas and spacing. Make actions usable with touch and keyboard, with hover as an enhancement.
- Check UI changes at 320 CSS px, at a wider phone width, and on desktop. Verify landscape layouts, safe areas, and on-screen keyboard behavior where they affect the UI.

## Development workflow

- Maintain `docs/spec.md` with the project's requirements and intended behavior. Update it as those change.
- Track implementation in `docs/roadmap.md` using Markdown checkboxes. Check off items as they are completed.
- You may commit at meaningful milestones. Keep each commit focused and reviewable, and include related documentation updates.
