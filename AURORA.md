# Aurora home screen for InvisiProxy-Legacy

What changed (everything else is stock InvisiProxy-Legacy, AGPL-3.0):
- `views/index.html` is the new main screen: tab sidebar, the "Aurora" name in an aurora-borealis gradient, clock, weather chip, search bar with string lights, shortcut tiles (+ add your own), starfield and snow.
- The "Overview" section of the old home page is removed. The original page is saved as `backup/index.original.html`.
- Search and tiles use InvisiProxy's own scripts (`common.js`, `register-sw.js`, Scramjet), so they launch sites exactly like the old Scramjet page. The sidebar links to the existing pages (Web Proxies, Apps, YouTube, FAQ, Docs, Credits). Settings opens the existing proxy settings in a drawer.

Run it:
1. `pnpm install` (Node 20+)
2. `pnpm start` (or `pnpm run build` then `pnpm run manual-start`)
3. Open the address the server prints in the terminal
To host it on Fly, the repo's Dockerfile works: `fly launch` then `fly deploy`.

Notes:
- It cannot be a single .html file: the proxy needs InvisiProxy's server, service workers and Wisp.
- The weather chip calls ipwho.is and open-meteo.com from the visitor's browser. Set `SHOW_WEATHER = false` at the top of the script in `views/index.html` to turn it off.
- Tile icons come from icons.duckduckgo.com and fall back to a letter.
- To remove the Santa hat, delete the `<svg class="au-hat">` block.

## Deploying on Fly (trimmed package)
This folder has only the files needed to run. The Dockerfile uses `pnpm install --frozen-lockfile` (no `pnpm update`), skips the Playwright browser download that broke npm installs, and runs the build with `node run-command.mjs build`. Give the machine at least 1 GB of memory for the install: `fly scale memory 1024`.
