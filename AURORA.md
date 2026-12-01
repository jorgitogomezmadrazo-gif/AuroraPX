# Aurora home screen for InvisiProxy LTS v8

This is stock InvisiProxy LTS 8.4.2 (AGPL-3.0, https://github.com/InvisiProxy/InvisiProxyLTS)
with the Aurora home screen added. Everything Aurora lives in four places:

- `src/client/pages/AuroraHome.tsx`: the page (sidebar, search bar, tiles, settings hooks).
- `views/assets/css/aurora.css`: the look, scoped to `#au-root`.
- `views/assets/js/aurora.js`: clock, weather chip, shortcut tiles, string lights, starfield and snow.
- `src/client/pages.ts`: Aurora is now the page at `/`. The stock overview page moved to `/overview`.

Other changes from stock:
- `src/server/handler.ts`: the root now serves Aurora instead of the Browse page.
- `.dockerignore` no longer excludes `vendor/`. The Scramjet v3 build is in there and the site build needs it.

Browsing page (when you are on a website):
- `src/client/pages/ProxyFrame.tsx`, `views/assets/css/aurora-frame.css`, `views/assets/js/aurora-frame.js`: an Aurora sidebar on the left lists every open tab, each with an always-visible close (x) button, plus New tab and Home. The site fills the right side.
- On phones the sidebar slides over the page. Use the tabs button at the bottom-left to open it, and tap outside it to close it. On a computer, the arrow at the top of the sidebar hides it.
- The ghost button at the top left of the address bar now goes to the Aurora home page.
- `views/assets/css/tab-frames.css`: site frames now fill their container instead of the whole window.

What carried over from the old Aurora:
- Search and tiles launch sites through InvisiProxy's own `common.js`, exactly like the Browse page.
- "Settings" opens InvisiProxy's full settings modal. "Connection" opens a drawer with the quick proxy settings (transport, proxy version, region, Wisp server). "Mirrors" opens the mirror-link dispenser.
- The sidebar links to Browse, Apps, Overview, FAQ, Docs and Credits. The old YouTube preset page no longer exists in v8.
- The weather chip calls ipwho.is and open-meteo.com from the visitor's browser. Set `SHOW_WEATHER = false` at the top of `views/assets/js/aurora.js` to turn it off.
- To remove the Santa hat, delete the `<svg class="au-hat">` block in `AuroraHome.tsx`.

Run it:
1. `pnpm install` (Node 26, see `engines` in package.json)
2. `pnpm start`

Deploy on Fly: `fly launch` (keep the Dockerfile, internal port 8080), `fly scale memory 1024`, `fly deploy`.
The Dockerfile uses `node:26-alpine` and downloads the finalwisp Wisp server (x86_64 only).
